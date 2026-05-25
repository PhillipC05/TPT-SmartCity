const express = require('express');
const cors = require('cors');
const { query } = require('../../shared/db');
const { asyncHandler, errorHandler, notFoundHandler, responseMiddleware, standardLimiter, validate, Joi } = require('../../shared/middleware');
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
const metrics = createMetricsRegistry('water_service');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'water-service',
  version: '0.1.0'
});

// Health Check Endpoints (liveness, readiness, full health)
const health = createHealthRoutes({
  serviceName: 'Water Network Monitoring Service',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

app.get('/api/water/status', asyncHandler(async (req, res) => {
  const result = await query('SELECT NOW() as db_time');
  res.success({
    status: 'online',
    service: 'Water Network Monitoring Service',
    version: '0.1.0',
    database: 'connected',
    dbTime: result.rows[0].db_time,
    timestamp: new Date().toISOString()
  });
}));

// Water Network Monitoring - aggregate latest sensors
app.get('/api/water/network', asyncHandler(async (req, res) => {
  const sensorsResult = await query(`
    SELECT id, name, location, pressure, flow_rate, quality_index, status, last_reading
    FROM water_sensors 
    ORDER BY name
  `);

  const latestReadings = await query(`
    SELECT sensor_id, AVG(pressure) as avg_pressure, AVG(flow_rate) as avg_flow, AVG(quality_index) as avg_quality
    FROM water_sensor_readings 
    WHERE timestamp > NOW() - INTERVAL '1 hour'
    GROUP BY sensor_id
  `);

  const sensors = sensorsResult.rows.map(row => {
    const reading = latestReadings.rows.find(r => r.sensor_id === row.id);
    return {
      ...row,
      pressure: reading ? reading.avg_pressure : row.pressure,
      flow: row.flow_rate,
      qualityIndex: reading ? reading.avg_quality : row.quality_index
    };
  });

  const totalConsumption = await query('SELECT SUM(flow_rate) * 3600 as today_consumption FROM water_sensor_readings WHERE DATE(timestamp) = CURRENT_DATE');

  res.success({
    pressure: sensors.reduce((sum, s) => sum + (s.pressure || 0), 0) / sensors.length,
    flowRate: sensors.reduce((sum, s) => sum + (s.flow_rate || 0), 0),
    consumptionToday: parseFloat(totalConsumption.rows[0].today_consumption || 0),
    leakDetected: sensors.some(s => (s.pressure || 0) < 2),
    qualityIndex: sensors.reduce((sum, s) => sum + (s.quality_index || 0), 0) / sensors.length,
    sensors,
    lastUpdate: new Date().toISOString()
  });
}));

// Outage Detection System
app.get('/api/water/outages', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM water_outages 
    WHERE status != 'resolved' 
    ORDER BY reported_at DESC
  `);

  const activeOutages = result.rows.length;

  res.success({
    activeOutages,
    outages: result.rows.map(row => ({
      ...row,
      estimatedRepair: row.estimated_repair,
      reported: row.reported_at
    })),
    updated: new Date().toISOString()
  });
}));

// Waste Collection Management
app.get('/api/waste/collection', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM waste_routes 
    ORDER BY scheduled_date
  `);

  const scheduled = await query("SELECT COUNT(*) FROM waste_routes WHERE status = 'scheduled'");
  const completed = await query("SELECT COUNT(*) FROM waste_routes WHERE status = 'completed'");
  const inProgress = await query("SELECT COUNT(*) FROM waste_routes WHERE status = 'active'");

  res.success({
    scheduledToday: parseInt(scheduled.rows[0].count),
    completed: parseInt(completed.rows[0].count),
    inProgress: parseInt(inProgress.rows[0].count),
    routes: result.rows.map(row => ({
      ...row,
      binsCollected: row.bins_collected,
      nextZone: row.next_zone
    })),
    lastUpdate: new Date().toISOString()
  });
}));

// Smart Street Lighting Control
app.get('/api/lighting/status', asyncHandler(async (req, res) => {
  const lightsResult = await query('SELECT * FROM street_lights');
  const zoneStats = await query(`
    SELECT zone, COUNT(*) as count, AVG(brightness) as avg_brightness, 
    STRING_AGG(status, ', ') as statuses
    FROM street_lights GROUP BY zone
  `);

  const total = lightsResult.rows.length;
  const online = lightsResult.rows.filter(l => l.status === 'on').length;
  const powered = lightsResult.rows.filter(l => l.power_usage_w > 0).length;

  res.success({
    totalLights: total,
    online,
    powered,
    dimLevel: Math.round(zoneStats.rows.reduce((sum, z) => sum + (z.avg_brightness || 0), 0) / zoneStats.rows.length),
    zones: zoneStats.rows.map(row => ({
      name: row.zone,
      status: row.statuses,
      brightness: Math.round(row.avg_brightness || 0)
    })),
    updated: new Date().toISOString()
  });
}));

// Utility Billing Integration
app.get('/api/billing/overview', asyncHandler(async (req, res) => {
  const result = await query('SELECT * FROM utility_billing ORDER BY period_start DESC LIMIT 1');

  if (result.rows.length === 0) {
    return res.success({
      totalAccounts: 0,
      pendingInvoices: 0,
      monthlyRevenue: 0,
      paymentRate: 0,
      dueDate: null,
      lastUpdate: new Date().toISOString()
    });
  }

  const row = result.rows[0];
  res.success({
    totalAccounts: row.total_accounts,
    pendingInvoices: row.pending_invoices,
    monthlyRevenue: row.monthly_revenue,
    paymentRate: row.payment_rate,
    dueDate: row.due_date,
    lastUpdate: new Date().toISOString()
  });
}));

// Asset Maintenance Scheduling
app.get('/api/maintenance/schedule', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM maintenance_tasks 
    WHERE status != 'completed' 
    ORDER BY due ASC
  `);

  const overdue = await query("SELECT COUNT(*) FROM maintenance_tasks WHERE due < NOW() AND status != 'completed'");
  const scheduled = result.rows.length;

  res.success({
    scheduledTasks: scheduled,
    overdue: parseInt(overdue.rows[0].count),
    tasks: result.rows.map(row => ({
      ...row,
      due: row.due
    })),
    generatedAt: new Date().toISOString()
  });
}));

async function seedDemoData() {
  try {
    // Seed water sensors
    const count = await query('SELECT COUNT(*) FROM water_sensors');
    if (parseInt(count.rows[0].count) === 0) {
      await query(`
        INSERT INTO water_sensors (id, name, location, pressure, flow_rate, quality_index, status) VALUES
        ('ws-north', 'North Reservoir', 'North Water Treatment Plant', 4.3, 312, 98.2, 'active'),
        ('ws-south', 'South District', 'Southern Distribution Hub', 4.1, 287, 96.8, 'active'),
        ('ws-east', 'East Industrial', 'Industrial Zone Pump Station', 4.4, 421, 95.1, 'maintenance'),
        ('ws-west', 'West Residential', 'Western Tank Area', 4.0, 227, 97.5, 'active')
      `);
      console.log('✅ Seeded water_sensors');
    }

    // Seed outages
    const outageCount = await query('SELECT COUNT(*) FROM water_outages');
    if (parseInt(outageCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO water_outages (id, type, location, affected, status, estimated_repair, reported_at) VALUES
        ('out-001', 'pipe_break', 'Oak Street between 5th and 6th', 247, 'in_progress', '90 minutes', NOW() - INTERVAL '75 minutes')
      `);
      console.log('✅ Seeded water_outages');
    }

    // Seed waste routes
    const wasteCount = await query('SELECT COUNT(*) FROM waste_routes');
    if (parseInt(wasteCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO waste_routes (id, name, status, bins_collected, next_zone, scheduled_date) VALUES
        ('route-north', 'North Residential', 'completed', 147, 'Residential West', CURRENT_DATE),
        ('route-east', 'East Industrial', 'active', 92, 'Industrial Park', CURRENT_DATE),
        ('route-south', 'South Commercial', 'scheduled', 0, 'Commercial District', CURRENT_DATE)
      `);
      console.log('✅ Seeded waste_routes');
    }

    // Seed street lights
    const lightCount = await query('SELECT COUNT(*) FROM street_lights');
    if (parseInt(lightCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO street_lights (id, zone, status, brightness, power_usage_w) VALUES
        ('light-dt-001', 'Downtown', 'on', 100, 150.0),
        ('light-res-001', 'Residential', 'dimmed', 60, 90.0),
        ('light-hw-001', 'Highway', 'on', 85, 120.0),
        ('light-park-001', 'Park Area', 'off', 0, 0.0)
      `);
      console.log('✅ Seeded street_lights');
    }

    // Seed billing
    const billingCount = await query('SELECT COUNT(*) FROM utility_billing');
    if (parseInt(billingCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO utility_billing (period_start, period_end, total_accounts, pending_invoices, monthly_revenue, payment_rate) VALUES
        (CURRENT_DATE - INTERVAL '1 month', CURRENT_DATE, 12847, 412, 847250.00, 96.8)
      `);
      console.log('✅ Seeded utility_billing');
    }

    // Seed maintenance
    const maintCount = await query('SELECT COUNT(*) FROM maintenance_tasks');
    if (parseInt(maintCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO maintenance_tasks (id, asset, type, due, priority) VALUES
        ('maint-042', 'Pump Station #3', 'inspection', NOW() + INTERVAL '1 day', 'medium'),
        ('maint-047', 'Water Filter #7', 'replacement', NOW() + INTERVAL '3 days', 'high'),
        ('maint-051', 'Valve Network B', 'calibration', NOW() + INTERVAL '14 days', 'low')
      `);
      console.log('✅ Seeded maintenance_tasks');
    }

  } catch (err) {
    console.error('Water seed error:', err);
  }
}

// ============================================
// NOT FOUND & ERROR HANDLER
// ============================================

app.use(errorTracker.sentryErrorHandler);
app.use(authErrorHandler);
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 3007;

app.listen(PORT, async () => {
  console.log(`💧 Water & Utility Service running on port ${PORT}`);
  console.log(`📡 API Status: http://localhost:${PORT}/api/water/status`);
  await seedDemoData();
  console.log(`✅ Phase 7 modules loaded with PostgreSQL`);
});