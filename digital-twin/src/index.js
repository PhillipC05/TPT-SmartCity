const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const { query } = require('../../shared/db');
const { asyncHandler, errorHandler, notFoundHandler, responseMiddleware, standardLimiter } = require('../../shared/middleware');
const { createAuthMiddleware, authErrorHandler } = require('../../shared/middleware/auth');
const { createHealthRoutes } = require('../../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../../shared/metrics');
const { initErrorTracking } = require('../../shared/errorTracking');

const app = express();
app.use(cors());
app.use(express.json());
app.use(responseMiddleware);
app.use(standardLimiter);

// JWT Authentication (health/metrics/status endpoints are public)
app.use(createAuthMiddleware());

// Prometheus Metrics
const metrics = createMetricsRegistry('digital_twin_service');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'digital-twin',
  version: '0.1.0'
});

const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3008;

// Health Check Endpoints
const health = createHealthRoutes({
  serviceName: 'Digital Twin Service',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

// Circuit breaker state for database operations
const circuitBreaker = {
  state: 'closed', // 'closed' | 'open' | 'half-open'
  failureCount: 0,
  failureThreshold: 3,
  successThreshold: 2,
  timeout: 30000,
  lastFailureTime: null
};

function isCircuitOpen() {
  if (circuitBreaker.state === 'open') {
    if (Date.now() - circuitBreaker.lastFailureTime > circuitBreaker.timeout) {
      circuitBreaker.state = 'half-open';
      console.log('Circuit breaker tripped to half-open');
      return false;
    }
    return true;
  }
  return false;
}

function recordSuccess() {
  circuitBreaker.failureCount = 0;
  if (circuitBreaker.state === 'half-open') {
    circuitBreaker.state = 'closed';
    console.log('Circuit breaker reset to closed');
  }
}

function recordFailure() {
  circuitBreaker.failureCount++;
  circuitBreaker.lastFailureTime = Date.now();
  if (circuitBreaker.failureCount >= circuitBreaker.failureThreshold) {
    circuitBreaker.state = 'open';
    console.error(`Circuit breaker opened after ${circuitBreaker.failureCount} failures`);
  }
}

async function safeDbQuery(queryFn, fallback) {
  if (isCircuitOpen()) {
    console.warn('Circuit breaker open - using fallback');
    return fallback();
  }
  try {
    const result = await queryFn();
    recordSuccess();
    return result;
  } catch (err) {
    recordFailure();
    console.error('DB query failed:', err.message);
    return fallback();
  }
}

// In-memory city state
const cityState = {
  buildings: new Map(),
  roads: new Map(),
  utilities: new Map(),
  sensors: new Map(),
  vehicles: new Map(),
  incidents: new Map()
};

const stateHistory = [];
const MAX_HISTORY_LENGTH = 10000;

// Load state from database on startup
async function loadCityState() {
  const result = await safeDbQuery(
    async () => {
      const buildingsRes = await query('SELECT * FROM digital_twin_buildings');
      const infrastructureRes = await query('SELECT * FROM digital_twin_infrastructure');
      const sensorsRes = await query('SELECT * FROM digital_twin_sensor_sync ORDER BY last_sync DESC');
      return { buildingsRes, infrastructureRes, sensorsRes };
    },
    () => ({ buildingsRes: { rows: [] }, infrastructureRes: { rows: [] }, sensorsRes: { rows: [] } })
  );

  result.buildingsRes.rows.forEach(row => cityState.buildings.set(row.id, row));
  result.infrastructureRes.rows.forEach(row => {
    if (row.type === 'road') cityState.roads.set(row.id, row);
    else cityState.utilities.set(row.id, row);
  });
  result.sensorsRes.rows.forEach(row => cityState.sensors.set(row.id, row));

  console.log(`✅ Loaded ${result.buildingsRes.rows.length} buildings, ${result.infrastructureRes.rows.length} infra, ${result.sensorsRes.rows.length} sensors from DB`);
}

// Synchronize state across all connected clients
function broadcastStateUpdate(entityType, entityId, data) {
  io.emit('state-update', {
    type: entityType,
    id: entityId,
    data: data,
    timestamp: Date.now()
  });
}

// Record state point for historical playback (persist to DB)
async function recordStatePoint() {
  const snapshot = {
    timestamp: Date.now(),
    entity_type: 'city_snapshot',
    state: JSON.stringify({
      sensors: Object.fromEntries(cityState.sensors),
      utilities: Object.fromEntries(cityState.utilities),
      incidents: Object.fromEntries(cityState.incidents),
      total_entities: Object.values(cityState).reduce((sum, map) => sum + map.size, 0)
    })
  };

  await safeDbQuery(
    async () => {
      await query(`
        INSERT INTO digital_twin_state_history (entity_type, entity_id, state, timestamp, event_type)
        VALUES ($1, 'global', $2, NOW(), 'snapshot')
      `, [snapshot.entity_type, snapshot.state]);
    },
    () => { /* silent fallback — state recording is non-critical */ }
  );

  stateHistory.push(snapshot);
  if (stateHistory.length > MAX_HISTORY_LENGTH) {
    stateHistory.shift();
  }
}

// Socket.io Connection Handler
io.on('connection', (socket) => {
  console.log(`Digital Twin client connected: ${socket.id}`);

  // Send full initial state
  socket.emit('initial-state', {
    buildings: Object.fromEntries(cityState.buildings),
    roads: Object.fromEntries(cityState.roads),
    sensors: Object.fromEntries(cityState.sensors),
    vehicles: Object.fromEntries(cityState.vehicles),
    utilities: Object.fromEntries(cityState.utilities),
    incidents: Object.fromEntries(cityState.incidents)
  });

  // Entity control commands
  socket.on('control-command', (command) => {
    console.log(`Control command received: ${command.action} on ${command.target}`);
    io.emit('command-executed', command);
  });

  // Historical playback request
  socket.on('get-historical-range', (range) => {
    const { startTime, endTime } = range;
    const filtered = stateHistory.filter(s =>
      s.timestamp >= startTime && s.timestamp <= endTime
    );
    socket.emit('historical-data', filtered);
  });

  socket.on('disconnect', () => {
    console.log(`Digital Twin client disconnected: ${socket.id}`);
  });
});

// API Endpoints
app.get('/api/state', asyncHandler(async (req, res) => {
  const buildingsRes = await query('SELECT id, name, type, state FROM digital_twin_buildings');
  const sensorsRes = await query('SELECT * FROM digital_twin_sensor_sync ORDER BY last_sync DESC LIMIT 50');

  res.success({
    buildings: buildingsRes.rows,
    sensors: sensorsRes.rows,
    timestamp: Date.now()
  });
}));

app.post('/api/update/:entityType/:entityId', asyncHandler(async (req, res) => {
  const { entityType, entityId } = req.params;

  if (cityState[entityType]) {
    const newState = {
      ...req.body,
      lastUpdated: Date.now()
    };
    cityState[entityType].set(entityId, newState);
    broadcastStateUpdate(entityType, entityId, newState);

    // Persist to DB — use safe entity type mapping
    try {
      const tableMap = {
        building: 'digital_twin_buildings',
        infrastructure: 'digital_twin_infrastructure',
        sensor: 'digital_twin_sensor_sync',
        vehicle: 'transit_vehicles',
        incident: 'traffic_incidents'
      };
      const tableName = tableMap[entityType];
      if (tableName) {
        await query(
          'UPDATE ' + tableName + ' SET state = $1, last_updated = NOW() WHERE id = $2',
          [JSON.stringify(newState), entityId]
        );
      }
    } catch (err) {
      console.error('DB update error:', err);
    }
  }

  res.success({ updated: true });
}));

app.get('/api/history', (req, res) => {
  res.success({
    count: stateHistory.length,
    earliest: stateHistory[0]?.timestamp,
    latest: stateHistory[stateHistory.length - 1]?.timestamp
  });
});

// Simulation loop
setInterval(recordStatePoint, 1000);

async function seedDemoData() {
  try {
    const buildingCount = await query('SELECT COUNT(*) FROM digital_twin_buildings');
    if (parseInt(buildingCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO digital_twin_buildings (id, name, type, latitude, longitude, geometry, state, height, floors) VALUES
        ('bld-001', 'City Hall', 'public', -36.8485, 174.7633, '{"vertices": [[0,0,0],[10,0,0],[10,20,0],[0,20,0],[0,0,30],[10,0,30],[10,20,30],[0,20,30]]}', '{"occupancy": 0.45, "energy": 250}', 30, 5),
        ('bld-002', 'Central Bank', 'commercial', -36.8512, 174.7665, '{"vertices": [[-8,0,0],[8,0,0],[8,25,0],[-8,25,0],[-8,0,40],[8,0,40],[8,25,40],[-8,25,40]]}', '{"occupancy": 0.72, "energy": 450}', 40, 8),
        ('bld-003', 'Residential Tower A', 'residential', -36.8321, 174.7894, '{"vertices": [[0,0,0],[12,0,0],[12,12,0],[0,12,0],[0,0,60],[12,0,60],[12,12,60],[0,12,60]]}', '{"occupancy": 0.88, "energy": 180}', 60, 20)
      `);
      console.log('✅ Seeded digital twin buildings');
    }

    const infraCount = await query('SELECT COUNT(*) FROM digital_twin_infrastructure');
    if (parseInt(infraCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO digital_twin_infrastructure (id, name, type, geometry, state, category) VALUES
        ('inf-001', 'Main Street', 'road', '{"coordinates": [[-50,0], [50,0]]}', '{"traffic": "medium", "condition": "good"}', 'transportation'),
        ('inf-002', 'Power Substation Alpha', 'power_line', '{"coordinates": [[20,20], [40,40]]}', '{"load": 75, "status": "nominal"}', 'utilities')
      `);
      console.log('✅ Seeded digital twin infrastructure');
    }

    const sensorCount = await query('SELECT COUNT(*) FROM digital_twin_sensor_sync');
    if (parseInt(sensorCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO digital_twin_sensor_sync (id, building_id, sensor_type, data, coordinates, last_sync) VALUES
        ('sensor-001', 'bld-001', 'occupancy', '{"count": 45, "capacity": 100}', '{"lat": -36.8485, "lng": 174.7633}', NOW()),
        ('sensor-002', 'bld-002', 'energy', '{"usage": 250, "voltage": 240}', '{"lat": -36.8512, "lng": 174.7665}', NOW())
      `);
      console.log('✅ Seeded digital twin sensors');
    }
  } catch (err) {
    console.error('Seed error:', err);
  }
}

// ============================================
// NOT FOUND & ERROR HANDLER
// ============================================

app.use(errorTracker.sentryErrorHandler);
app.use(authErrorHandler);
app.use(notFoundHandler);
app.use(errorHandler);

server.listen(PORT, async () => {
  console.log(`✅ Digital Twin Service running on port ${PORT}`);
  await loadCityState();
  await seedDemoData();
  console.log(`   Real-time synchronization active`);
  console.log(`   Historical recording enabled`);
  console.log(`   PostgreSQL integration active`);
});