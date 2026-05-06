const express = require('express');
const cors = require('cors');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

// Database connection
const pool = new Pool({
  host: process.env.DATABASE_HOST || 'localhost',
  port: process.env.DATABASE_PORT || 5432,
  database: process.env.DATABASE_NAME || 'tpt_smartcity',
  user: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'development_password_123',
  max: 10
});

// ============================================
// HEALTH & STATUS
// ============================================

app.get('/api/traffic/status', async (req, res) => {
  try {
    const dbResult = await pool.query('SELECT NOW() as db_time');
    res.json({
      status: 'online',
      service: 'Traffic Management Service',
      version: '1.0.0',
      database: 'connected',
      dbTime: dbResult.rows[0].db_time,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      service: 'Traffic Management Service',
      database: 'disconnected',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// ============================================
// INTERSECTIONS
// ============================================

app.get('/api/traffic/intersections', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT i.*, 
        COUNT(DISTINCT tl.id) as light_count,
        COUNT(DISTINCT ts.id) as sensor_count
      FROM intersections i
      LEFT JOIN traffic_lights tl ON i.id = tl.intersection_id
      LEFT JOIN traffic_sensors ts ON i.id = ts.intersection_id
      GROUP BY i.id
      ORDER BY i.name
    `);
    res.json({ count: result.rowCount, intersections: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch intersections', message: error.message });
  }
});

app.get('/api/traffic/intersections/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT i.*, 
        json_agg(DISTINCT jsonb_build_object(
          'id', tl.id, 'direction', tl.direction, 'state', tl.current_state, 
          'timer', tl.timer_seconds, 'override', tl.is_override
        )) as lights,
        json_agg(DISTINCT jsonb_build_object(
          'id', ts.id, 'type', ts.type, 'lane', ts.lane, 'status', ts.status
        )) as sensors
      FROM intersections i
      LEFT JOIN traffic_lights tl ON i.id = tl.intersection_id
      LEFT JOIN traffic_sensors ts ON i.id = ts.intersection_id
      WHERE i.id = $1
      GROUP BY i.id`,
      [id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Intersection not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch intersection', message: error.message });
  }
});

// ============================================
// TRAFFIC LIGHTS
// ============================================

app.get('/api/traffic/lights', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT tl.*, i.name as intersection_name, i.latitude, i.longitude
      FROM traffic_lights tl
      JOIN intersections i ON tl.intersection_id = i.id
      ORDER BY i.name, tl.direction
    `);
    res.json({ count: result.rowCount, lights: result.rows, lastUpdate: new Date().toISOString() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch traffic lights', message: error.message });
  }
});

app.get('/api/traffic/lights/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT tl.*, i.name as intersection_name
      FROM traffic_lights tl
      JOIN intersections i ON tl.intersection_id = i.id
      WHERE tl.id = $1
    `, [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Traffic light not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch traffic light', message: error.message });
  }
});

app.put('/api/traffic/lights/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, timer, override, override_reason, override_by } = req.body;
    
    if (!['green', 'yellow', 'red', 'flashing'].includes(status)) {
      return res.status(400).json({ error: 'Invalid traffic light status. Must be: green, yellow, red, flashing' });
    }
    
    const result = await pool.query(`
      UPDATE traffic_lights 
      SET current_state = $1,
          timer_seconds = COALESCE($2, timer_seconds),
          is_override = COALESCE($3, is_override),
          override_state = CASE WHEN $3 THEN $1 ELSE NULL END,
          override_by = CASE WHEN $3 THEN $5 ELSE NULL END,
          override_reason = CASE WHEN $3 THEN $4 ELSE NULL END,
          last_changed = NOW()
      WHERE id = $6
      RETURNING *
    `, [status, timer, override || false, override_reason, override_by, id]);
    
    if (result.rowCount === 0) return res.status(404).json({ error: 'Traffic light not found' });
    
    // Log state change
    await pool.query(
      `INSERT INTO traffic_light_history (light_id, state, duration_seconds) VALUES ($1, $2, $3)`,
      [id, status, timer || 30]
    );
    
    res.json({
      success: true,
      light: result.rows[0],
      message: `Traffic light ${id} updated to ${status}`,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update traffic light', message: error.message });
  }
});

// Batch update all lights at an intersection
app.put('/api/traffic/intersections/:id/lights', async (req, res) => {
  try {
    const { id } = req.params;
    const { pattern, duration } = req.body;
    
    // Patterns: 'standard', 'all_red', 'emergency', 'pedestrian'
    let updates = [];
    
    switch(pattern) {
      case 'all_red':
        updates = [['red', 60]];
        break;
      case 'emergency':
        updates = [['flashing', 300]];
        break;
      case 'pedestrian':
        updates = [['red', 30], ['red', 30], ['green', 30], ['green', 30]];
        break;
      default:
        return res.status(400).json({ error: 'Invalid pattern' });
    }
    
    const lightsResult = await pool.query(
      'SELECT id, direction FROM traffic_lights WHERE intersection_id = $1 ORDER BY direction',
      [id]
    );
    
    for (let i = 0; i < lightsResult.rows.length; i++) {
      const update = updates[i % updates.length];
      await pool.query(
        `UPDATE traffic_lights SET current_state = $1, timer_seconds = $2, last_changed = NOW() WHERE id = $3`,
        [update[0], update[1], lightsResult.rows[i].id]
      );
    }
    
    res.json({ success: true, message: `Intersection ${id} set to ${pattern} pattern` });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update intersection lights', message: error.message });
  }
});

// ============================================
// TRAFFIC SENSORS
// ============================================

app.get('/api/traffic/sensors', async (req, res) => {
  try {
    const { intersection_id, status, type } = req.query;
    let query = `
      SELECT ts.*, i.name as intersection_name
      FROM traffic_sensors ts
      JOIN intersections i ON ts.intersection_id = i.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;
    
    if (intersection_id) {
      query += ` AND ts.intersection_id = $${++paramCount}`;
      params.push(intersection_id);
    }
    if (status) {
      query += ` AND ts.status = $${++paramCount}`;
      params.push(status);
    }
    if (type) {
      query += ` AND ts.type = $${++paramCount}`;
      params.push(type);
    }
    
    query += ' ORDER BY i.name, ts.lane';
    const result = await pool.query(query, params);
    res.json({ count: result.rowCount, sensors: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch sensors', message: error.message });
  }
});

app.post('/api/traffic/sensors', async (req, res) => {
  try {
    const { id, intersection_id, type, lane, latitude, longitude } = req.body;
    
    const result = await pool.query(
      `INSERT INTO traffic_sensors (id, intersection_id, type, lane, latitude, longitude, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'active')
       RETURNING *`,
      [id, intersection_id, type, lane, latitude, longitude]
    );
    
    res.status(201).json({ success: true, sensor: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Sensor ID already exists' });
    res.status(500).json({ error: 'Failed to create sensor', message: error.message });
  }
});

app.post('/api/traffic/sensor/reading', async (req, res) => {
  try {
    const { sensor_id, vehicle_count, average_speed, occupancy_percent } = req.body;
    
    // Validate sensor exists
    const sensorCheck = await pool.query('SELECT id FROM traffic_sensors WHERE id = $1', [sensor_id]);
    if (sensorCheck.rowCount === 0) return res.status(404).json({ error: 'Sensor not found' });
    
    // Save reading
    const readingResult = await pool.query(
      `INSERT INTO traffic_sensor_readings (sensor_id, vehicle_count, average_speed, occupancy_percent)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [sensor_id, vehicle_count || 0, average_speed, occupancy_percent]
    );
    
    // Update sensor last reading time
    await pool.query('UPDATE traffic_sensors SET last_reading = NOW() WHERE id = $1', [sensor_id]);
    
    // Update traffic flow
    const sensorInfo = await pool.query('SELECT intersection_id FROM traffic_sensors WHERE id = $1', [sensor_id]);
    const intersectionId = sensorInfo.rows[0]?.intersection_id;
    
    if (intersectionId) {
      const congestion = occupancy_percent > 85 ? 'critical' : occupancy_percent > 70 ? 'heavy' : occupancy_percent > 40 ? 'moderate' : 'light';
      await pool.query(
        `INSERT INTO traffic_flow (intersection_id, vehicle_count, average_speed, congestion_level)
         VALUES ($1, $2, $3, $4)`,
        [intersectionId, vehicle_count, average_speed, congestion]
      );
    }
    
    res.status(201).json({
      success: true,
      reading: readingResult.rows[0],
      message: 'Sensor reading recorded'
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to record sensor reading', message: error.message });
  }
});

app.get('/api/traffic/sensors/:id/readings', async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 100 } = req.query;
    
    const result = await pool.query(
      `SELECT * FROM traffic_sensor_readings 
       WHERE sensor_id = $1 
       ORDER BY timestamp DESC 
       LIMIT $2`,
      [id, parseInt(limit)]
    );
    
    res.json({ sensor_id: id, count: result.rowCount, readings: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch readings', message: error.message });
  }
});

// ============================================
// TRAFFIC FLOW & ANALYTICS
// ============================================

app.get('/api/traffic/flow', async (req, res) => {
  try {
    const { intersection_id, minutes = 15 } = req.query;
    const params = [];
    let paramCount = 0;
    
    let query = `
      SELECT 
        i.name as intersection_name,
        i.id as intersection_id,
        AVG(tf.vehicle_count)::int as avg_vehicle_count,
        AVG(tf.average_speed)::numeric(5,2) as avg_speed,
        MODE() WITHIN GROUP (ORDER BY tf.congestion_level) as congestion_level,
        COUNT(*) as sample_count,
        MAX(tf.timestamp) as last_update
      FROM traffic_flow tf
      JOIN intersections i ON tf.intersection_id = i.id
      WHERE tf.timestamp > NOW() - INTERVAL '1 minute' * $1
    `;
    params.push(parseInt(minutes) || 15);
    paramCount = 1;
    
    if (intersection_id) {
      query += ` AND tf.intersection_id = $${++paramCount}`;
      params.push(intersection_id);
    }
    
    query += ' GROUP BY i.id, i.name ORDER BY avg_speed ASC';
    
    const result = await pool.query(query, params);
    
    // Get overall stats
    const overallResult = await pool.query(`
      SELECT 
        COUNT(DISTINCT intersection_id) as active_intersections,
        AVG(vehicle_count)::int as avg_vehicles,
        AVG(average_speed)::numeric(5,2) as avg_speed
      FROM traffic_flow
      WHERE timestamp > NOW() - INTERVAL '1 minute' * $1
    `, [parseInt(minutes) || 15]);
    
    res.json({
      intersections: result.rowCount,
      activeIntersections: parseInt(overallResult.rows[0]?.active_intersections || 0),
      averageSpeed: parseFloat(overallResult.rows[0]?.avg_speed || 0),
      averageVehicleCount: parseInt(overallResult.rows[0]?.avg_vehicles || 0),
      flowData: result.rows,
      timeWindow: `${minutes} minutes`,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch traffic flow', message: error.message });
  }
});

// ============================================
// INCIDENTS
// ============================================

app.get('/api/traffic/incidents', async (req, res) => {
  try {
    const { status, severity, type } = req.query;
    
    let query = `
      SELECT ti.*, i.name as intersection_name
      FROM traffic_incidents ti
      LEFT JOIN intersections i ON ti.intersection_id = i.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;
    
    if (status) {
      query += ` AND ti.status = $${++paramCount}`;
      params.push(status);
    }
    if (severity) {
      query += ` AND ti.severity = $${++paramCount}`;
      params.push(severity);
    }
    if (type) {
      query += ` AND ti.type = $${++paramCount}`;
      params.push(type);
    }
    
    query += ' ORDER BY ti.reported_at DESC';
    
    const result = await pool.query(query, params);
    res.json({ count: result.rowCount, incidents: result.rows, lastUpdate: new Date().toISOString() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch incidents', message: error.message });
  }
});

app.get('/api/traffic/incidents/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(
      `SELECT ti.*, i.name as intersection_name
       FROM traffic_incidents ti
       LEFT JOIN intersections i ON ti.intersection_id = i.id
       WHERE ti.id = $1`,
      [id]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Incident not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch incident', message: error.message });
  }
});

app.post('/api/traffic/incidents', async (req, res) => {
  try {
    const { id, type, intersection_id, latitude, longitude, description, severity, reporter } = req.body;
    
    const result = await pool.query(
      `INSERT INTO traffic_incidents 
       (id, type, intersection_id, latitude, longitude, description, severity, status, reporter)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
       RETURNING *`,
      [id || `inc-${Date.now()}`, type, intersection_id, latitude, longitude, description, severity || 'medium', reporter || 'system']
    );
    
    res.status(201).json({
      success: true,
      incident: result.rows[0],
      message: 'Incident reported successfully'
    });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Incident ID already exists' });
    res.status(500).json({ error: 'Failed to create incident', message: error.message });
  }
});

app.put('/api/traffic/incidents/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, severity, description } = req.body;
    
    const result = await pool.query(
      `UPDATE traffic_incidents 
       SET status = COALESCE($1, status),
           severity = COALESCE($2, severity),
           description = COALESCE($3, description),
           resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
       WHERE id = $4
       RETURNING *`,
      [status, severity, description, id]
    );
    
    if (result.rowCount === 0) return res.status(404).json({ error: 'Incident not found' });
    res.json({ success: true, incident: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update incident', message: error.message });
  }
});

// ============================================
// PUBLIC TRANSIT - ROUTES
// ============================================

app.get('/api/traffic/transit/routes', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT r.*, 
        json_agg(DISTINCT jsonb_build_object(
          'id', rs.stop_id, 'name', ts.name, 'sequence', rs.sequence_order,
          'distance', rs.distance_from_start
        ) ORDER BY rs.sequence_order) as stops
      FROM transit_routes r
      LEFT JOIN route_stops rs ON r.id = rs.route_id
      LEFT JOIN transit_stops ts ON rs.stop_id = ts.id
      GROUP BY r.id
      ORDER BY r.route_number
    `);
    res.json({ count: result.rowCount, routes: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch routes', message: error.message });
  }
});

app.get('/api/traffic/transit/routes/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT r.*,
        json_agg(DISTINCT jsonb_build_object(
          'id', rs.stop_id, 'name', ts.name, 'sequence', rs.sequence_order,
          'distance', rs.distance_from_start, 'lat', ts.latitude, 'lng', ts.longitude
        ) ORDER BY rs.sequence_order) as stops
      FROM transit_routes r
      LEFT JOIN route_stops rs ON r.id = rs.route_id
      LEFT JOIN transit_stops ts ON rs.stop_id = ts.id
      WHERE r.id = $1
      GROUP BY r.id
    `, [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Route not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch route', message: error.message });
  }
});

app.post('/api/traffic/transit/routes', async (req, res) => {
  try {
    const { id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare } = req.body;
    
    const result = await pool.query(
      `INSERT INTO transit_routes (id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
       RETURNING *`,
      [id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare]
    );
    
    res.status(201).json({ success: true, route: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Route ID already exists' });
    res.status(500).json({ error: 'Failed to create route', message: error.message });
  }
});

// ============================================
// PUBLIC TRANSIT - STOPS
// ============================================

app.get('/api/traffic/transit/stops', async (req, res) => {
  try {
    const { route_id, zone } = req.query;
    let query = 'SELECT * FROM transit_stops WHERE 1=1';
    const params = [];
    let paramCount = 0;
    
    if (route_id) {
      query = `
        SELECT ts.*, rs.sequence_order, rs.distance_from_start
        FROM transit_stops ts
        JOIN route_stops rs ON ts.id = rs.stop_id
        WHERE rs.route_id = $1
        ORDER BY rs.sequence_order
      `;
      params.push(route_id);
    } else {
      if (zone) {
        query += ` AND zone = $${++paramCount}`;
        params.push(zone);
      }
      query += ' ORDER BY name';
    }
    
    const result = await pool.query(query, params);
    res.json({ count: result.rowCount, stops: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch stops', message: error.message });
  }
});

app.post('/api/traffic/transit/stops', async (req, res) => {
  try {
    const { id, name, latitude, longitude, zone, facilities } = req.body;
    
    const result = await pool.query(
      `INSERT INTO transit_stops (id, name, latitude, longitude, zone, facilities, is_accessible)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [id, name, latitude, longitude, zone, JSON.stringify(facilities || {}), true]
    );
    
    res.status(201).json({ success: true, stop: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Stop ID already exists' });
    res.status(500).json({ error: 'Failed to create stop', message: error.message });
  }
});

// ============================================
// PUBLIC TRANSIT - VEHICLES
// ============================================

app.get('/api/traffic/transit/vehicles', async (req, res) => {
  try {
    const { route_id, status } = req.query;
    let query = `
      SELECT tv.*, r.name as route_name, r.route_number, r.color as route_color,
        ts.name as next_stop_name
      FROM transit_vehicles tv
      JOIN transit_routes r ON tv.route_id = r.id
      LEFT JOIN transit_stops ts ON tv.next_stop_id = ts.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;
    
    if (route_id) {
      query += ` AND tv.route_id = $${++paramCount}`;
      params.push(route_id);
    }
    if (status) {
      query += ` AND tv.status = $${++paramCount}`;
      params.push(status);
    }
    
    query += ' ORDER BY r.route_number, tv.id';
    
    const result = await pool.query(query, params);
    res.json({ count: result.rowCount, vehicles: result.rows, lastUpdate: new Date().toISOString() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch vehicles', message: error.message });
  }
});

app.get('/api/traffic/transit/vehicles/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT tv.*, r.name as route_name, r.route_number, r.color as route_color,
        ts.name as next_stop_name
      FROM transit_vehicles tv
      JOIN transit_routes r ON tv.route_id = r.id
      LEFT JOIN transit_stops ts ON tv.next_stop_id = ts.id
      WHERE tv.id = $1
    `, [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Vehicle not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch vehicle', message: error.message });
  }
});

app.put('/api/traffic/transit/vehicles/:id/location', async (req, res) => {
  try {
    const { id } = req.params;
    const { latitude, longitude, speed, heading, next_stop_id, eta_next_stop, passenger_count } = req.body;
    
    const result = await pool.query(
      `UPDATE transit_vehicles 
       SET last_latitude = COALESCE($1, last_latitude),
           last_longitude = COALESCE($2, last_longitude),
           current_speed = COALESCE($3, current_speed),
           heading = COALESCE($4, heading),
           next_stop_id = COALESCE($5, next_stop_id),
           eta_next_stop = COALESCE($6, eta_next_stop),
           passenger_count = COALESCE($7, passenger_count),
           last_updated = NOW()
       WHERE id = $8
       RETURNING *`,
      [latitude, longitude, speed, heading, next_stop_id, eta_next_stop, passenger_count, id]
    );
    
    if (result.rowCount === 0) return res.status(404).json({ error: 'Vehicle not found' });
    
    // Log position history
    if (latitude && longitude) {
      await pool.query(
        `INSERT INTO vehicle_position_history (vehicle_id, latitude, longitude, speed, heading, passenger_count)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [id, latitude, longitude, speed, heading, passenger_count]
      );
    }
    
    res.json({ success: true, vehicle: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update vehicle location', message: error.message });
  }
});

// Legacy transit endpoint for backward compatibility
app.get('/api/traffic/transit', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT tv.*, r.name as route_name, r.route_number, r.color as route_color,
        ts.name as next_stop_name
      FROM transit_vehicles tv
      JOIN transit_routes r ON tv.route_id = r.id
      LEFT JOIN transit_stops ts ON tv.next_stop_id = ts.id
      WHERE tv.status = 'in_service'
      ORDER BY r.route_number
    `);
    res.json({ activeVehicles: result.rowCount, vehicles: result.rows, lastUpdate: new Date().toISOString() });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch transit data', message: error.message });
  }
});

// ============================================
// PARKING - LOTS
// ============================================

app.get('/api/traffic/parking/lots', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pl.*,
        COUNT(DISTINCT ps.id) as total_spaces,
        COUNT(DISTINCT CASE WHEN ps.status = 'available' THEN ps.id END) as available_spaces,
        COUNT(DISTINCT CASE WHEN ps.status = 'occupied' THEN ps.id END) as occupied_spaces,
        json_agg(DISTINCT jsonb_build_object(
          'type', pr.rate_type, 'base_rate', pr.base_rate, 'max_daily', pr.max_daily_rate
        )) as rates
      FROM parking_lots pl
      LEFT JOIN parking_spaces ps ON pl.id = ps.lot_id
      LEFT JOIN parking_rates pr ON pl.id = pr.lot_id
      GROUP BY pl.id
      ORDER BY pl.name
    `);
    res.json({ count: result.rowCount, lots: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch parking lots', message: error.message });
  }
});

app.get('/api/traffic/parking/lots/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT pl.*,
        COUNT(DISTINCT ps.id) as total_spaces,
        COUNT(DISTINCT CASE WHEN ps.status = 'available' THEN ps.id END) as available_spaces,
        COUNT(DISTINCT CASE WHEN ps.status = 'occupied' THEN ps.id END) as occupied_spaces,
        json_agg(DISTINCT jsonb_build_object(
          'type', pr.rate_type, 'base_rate', pr.base_rate, 'max_daily', pr.max_daily_rate
        )) as rates
      FROM parking_lots pl
      LEFT JOIN parking_spaces ps ON pl.id = ps.lot_id
      LEFT JOIN parking_rates pr ON pl.id = pr.lot_id
      WHERE pl.id = $1
      GROUP BY pl.id
    `, [id]);
    if (result.rowCount === 0) return res.status(404).json({ error: 'Parking lot not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch parking lot', message: error.message });
  }
});

app.post('/api/traffic/parking/lots', async (req, res) => {
  try {
    const { id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed, lot_type } = req.body;
    
    const result = await pool.query(
      `INSERT INTO parking_lots (id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed, lot_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed || ['car'], lot_type || 'surface']
    );
    
    res.status(201).json({ success: true, lot: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Lot ID already exists' });
    res.status(500).json({ error: 'Failed to create parking lot', message: error.message });
  }
});

// ============================================
// PARKING - SPACES
// ============================================

app.get('/api/traffic/parking/spaces', async (req, res) => {
  try {
    const { lot_id, status, type } = req.query;
    let query = `
      SELECT ps.*, pl.name as lot_name
      FROM parking_spaces ps
      JOIN parking_lots pl ON ps.lot_id = pl.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;
    
    if (lot_id) {
      query += ` AND ps.lot_id = $${++paramCount}`;
      params.push(lot_id);
    }
    if (status) {
      query += ` AND ps.status = $${++paramCount}`;
      params.push(status);
    }
    if (type) {
      query += ` AND ps.space_type = $${++paramCount}`;
      params.push(type);
    }
    
    query += ' ORDER BY pl.name, ps.space_number';
    
    const result = await pool.query(query, params);
    res.json({ count: result.rowCount, spaces: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch parking spaces', message: error.message });
  }
});

app.put('/api/traffic/parking/spaces/:id/status', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, vehicle_type, license_plate } = req.body;
    
    if (!['available', 'occupied', 'reserved', 'maintenance', 'out_of_order'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }
    
    const result = await pool.query(
      `UPDATE parking_spaces 
       SET status = $1, last_status_change = NOW()
       WHERE id = $2
       RETURNING *`,
      [status, id]
    );
    
    if (result.rowCount === 0) return res.status(404).json({ error: 'Parking space not found' });
    
    // Log occupancy change
    await pool.query(
      `INSERT INTO parking_occupancy_log (space_id, lot_id, status, vehicle_type, license_plate)
       VALUES ($1, $2, $3, $4, $5)`,
      [id, result.rows[0].lot_id, status, vehicle_type, license_plate]
    );
    
    res.json({ success: true, space: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update space status', message: error.message });
  }
});

// Legacy parking endpoint for backward compatibility
app.get('/api/traffic/parking', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT pl.id, pl.name, pl.total_capacity as capacity,
        COUNT(DISTINCT ps.id) as occupied,
        COUNT(DISTINCT CASE WHEN ps.status = 'available' THEN ps.id END) as available,
        json_agg(DISTINCT jsonb_build_object(
          'type', pr.rate_type, 'base_rate', pr.base_rate, 'currency', pr.currency
        )) as rates
      FROM parking_lots pl
      LEFT JOIN parking_spaces ps ON pl.id = ps.lot_id
      LEFT JOIN parking_rates pr ON pl.id = pr.lot_id
      GROUP BY pl.id
      ORDER BY pl.name
    `);
    
    const lots = result.rows.map(row => ({
      id: row.id,
      name: row.name,
      capacity: parseInt(row.capacity),
      occupied: parseInt(row.occupied) || 0,
      available: parseInt(row.available) || 0,
      rate: row.rates?.[0]?.base_rate ? `$${row.rates[0].base_rate}/hr` : 'N/A'
    }));
    
    res.json({
      totalCapacity: lots.reduce((sum, lot) => sum + lot.capacity, 0),
      totalOccupied: lots.reduce((sum, lot) => sum + lot.occupied, 0),
      lots: lots,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch parking data', message: error.message });
  }
});

// ============================================
// ROUTE OPTIMIZATION
// ============================================

app.post('/api/traffic/route', async (req, res) => {
  try {
    const { origin, destination, preferences = {} } = req.body;
    
    if (!origin || !destination) {
      return res.status(400).json({ error: 'Origin and destination are required' });
    }
    
    // Get active incidents that might affect routing
    const incidentsResult = await pool.query(`
      SELECT type, severity, latitude, longitude
      FROM traffic_incidents
      WHERE status = 'active' AND severity IN ('high', 'critical')
    `);
    
    // Get current traffic flow for congestion data
    const flowResult = await pool.query(`
      SELECT i.name, tf.congestion_level, i.latitude, i.longitude
      FROM traffic_flow tf
      JOIN intersections i ON tf.intersection_id = i.id
      WHERE tf.timestamp > NOW() - INTERVAL '30 minutes'
      ORDER BY tf.timestamp DESC
    `);
    
    const avoidAreas = incidentsResult.rows.map(inc => ({
      type: inc.type,
      severity: inc.severity,
      location: { lat: inc.latitude, lng: inc.longitude }
    }));
    
    const congestedAreas = flowResult.rows
      .filter(f => f.congestion_level === 'heavy' || f.congestion_level === 'critical')
      .map(f => ({
        intersection: f.name,
        level: f.congestion_level,
        location: { lat: f.latitude, lng: f.longitude }
      }));
    
    // Calculate mock route with real data consideration
    const baseDistance = Math.floor(Math.random() * 15) + 3;
    const baseTime = Math.floor(baseDistance * 2.5) + 5;
    const delayFactor = congestedAreas.length > 0 ? 1.3 : 1.0;
    
    res.json({
      origin,
      destination,
      distance: baseDistance,
      estimatedTime: Math.floor(baseTime * delayFactor),
      trafficConditions: congestedAreas.length > 3 ? 'heavy' : congestedAreas.length > 0 ? 'moderate' : 'light',
      avoidAreas: avoidAreas.slice(0, 5),
      congestedIntersections: congestedAreas.slice(0, 5),
      alternativeRoutes: [
        { 
          name: 'Highway Route',
          distance: baseDistance + 2, 
          estimatedTime: Math.floor(baseTime * 0.9), 
          via: 'Highway 7',
          trafficConditions: 'moderate'
        },
        { 
          name: 'Scenic Route',
          distance: baseDistance - 1, 
          estimatedTime: Math.floor(baseTime * 1.2), 
          via: 'River Road',
          trafficConditions: 'light'
        }
      ],
      calculatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to calculate route', message: error.message });
  }
});

// ============================================
// SERVER STARTUP
// ============================================

const PORT = process.env.PORT || 3001;

app.listen(PORT, () => {
  console.log(`🚦 Traffic Management Service running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/traffic/status`);
  console.log(`   Database: PostgreSQL`);
  console.log(`   Systems: Traffic Control, Transit, Parking`);
});
