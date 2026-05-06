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

app.get('/api/energy/status', async (req, res) => {
  try {
    const dbResult = await pool.query('SELECT NOW() as db_time');
    res.json({
      status: 'online',
      service: 'Energy Monitoring Service',
      version: '1.0.0',
      database: 'connected',
      dbTime: dbResult.rows[0].db_time,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'degraded',
      service: 'Energy Monitoring Service',
      database: 'disconnected',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// ============================================
// ENERGY ZONES
// ============================================

app.get('/api/energy/zones', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT z.*,
        COUNT(DISTINCT sm.id) as active_meters,
        COALESCE(SUM(sm.current_reading_kwh), 0) as total_consumption_kwh
      FROM energy_zones z
      LEFT JOIN smart_meters sm ON z.id = sm.zone_id AND sm.status = 'active'
      GROUP BY z.id
      ORDER BY z.name
    `);
    res.json({ count: result.rowCount, zones: result.rows });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch energy zones', message: error.message });
  }
});

// ============================================
// SMART METERS
// ============================================

app.get('/api/energy/meters', async (req, res) => {
  try {
    const { zone_id, type, status } = req.query;
    let query = `
      SELECT sm.*, z.name as zone_name
      FROM smart_meters sm
      JOIN energy_zones z ON sm.zone_id = z.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;

    if (zone_id) {
      query += ` AND sm.zone_id = $${++paramCount}`;
      params.push(zone_id);
    }
    if (type) {
      query += ` AND sm.meter_type = $${++paramCount}`;
      params.push(type);
    }
    if (status) {
      query += ` AND sm.status = $${++paramCount}`;
      params.push(status);
    }

    query += ' ORDER BY sm.meter_type, sm.id';

    const result = await pool.query(query, params);

    // Get aggregate stats
    const statsResult = await pool.query(`
      SELECT 
        COUNT(*) as total,
        COUNT(*) FILTER (WHERE status = 'active') as active,
        COUNT(*) FILTER (WHERE meter_type = 'residential') as residential,
        COUNT(*) FILTER (WHERE meter_type = 'commercial') as commercial,
        COUNT(*) FILTER (WHERE meter_type = 'industrial') as industrial,
        COALESCE(SUM(current_reading_kwh), 0) as total_readings
      FROM smart_meters
    `);

    res.json({
      count: result.rowCount,
      stats: statsResult.rows[0],
      meters: result.rows,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch meters', message: error.message });
  }
});

app.get('/api/energy/meters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT sm.*, z.name as zone_name
      FROM smart_meters sm
      JOIN energy_zones z ON sm.zone_id = z.id
      WHERE sm.id = $1
    `, [id]);

    if (result.rowCount === 0) return res.status(404).json({ error: 'Meter not found' });

    // Get latest reading
    const readingResult = await pool.query(`
      SELECT * FROM energy_consumption_readings
      WHERE meter_id = $1
      ORDER BY timestamp DESC
      LIMIT 1
    `, [id]);

    const meter = result.rows[0];
    meter.latest_reading = readingResult.rows[0] || null;

    res.json(meter);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch meter', message: error.message });
  }
});

app.post('/api/energy/meters', async (req, res) => {
  try {
    const { id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating } = req.body;

    if (!id || !zone_id || !meter_type || !location) {
      return res.status(400).json({ error: 'id, zone_id, meter_type, and location are required' });
    }

    if (!['residential', 'commercial', 'industrial'].includes(meter_type)) {
      return res.status(400).json({ error: 'meter_type must be: residential, commercial, or industrial' });
    }

    const result = await pool.query(
      `INSERT INTO smart_meters (id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
       RETURNING *`,
      [id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating]
    );

    res.status(201).json({ success: true, meter: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Meter ID already exists' });
    if (error.code === '23503') return res.status(400).json({ error: 'Invalid zone_id' });
    res.status(500).json({ error: 'Failed to create meter', message: error.message });
  }
});

app.put('/api/energy/meters/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, location, peak_capacity_kw, current_reading_kwh } = req.body;

    const result = await pool.query(
      `UPDATE smart_meters 
       SET status = COALESCE($1, status),
           location = COALESCE($2, location),
           peak_capacity_kw = COALESCE($3, peak_capacity_kw),
           current_reading_kwh = COALESCE($4, current_reading_kwh),
           last_reading = CASE WHEN $4 IS NOT NULL THEN NOW() ELSE last_reading END
       WHERE id = $5
       RETURNING *`,
      [status, location, peak_capacity_kw, current_reading_kwh, id]
    );

    if (result.rowCount === 0) return res.status(404).json({ error: 'Meter not found' });
    res.json({ success: true, meter: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update meter', message: error.message });
  }
});

app.get('/api/energy/meters/:id/readings', async (req, res) => {
  try {
    const { id } = req.params;
    const { limit = 100, hours } = req.query;

    let query = `
      SELECT * FROM energy_consumption_readings
      WHERE meter_id = $1
    `;
    const params = [id];

    if (hours) {
      query += ` AND timestamp > NOW() - INTERVAL '1 hour' * $${params.length + 1}`;
      params.push(parseInt(hours));
    }

    query += ` ORDER BY timestamp DESC LIMIT $${params.length + 1}`;
    params.push(parseInt(limit));

    const result = await pool.query(query, params);

    // Get aggregate stats for the meter
    const statsResult = await pool.query(`
      SELECT 
        AVG(usage_kwh)::numeric(10,4) as avg_usage,
        MAX(usage_kwh) as peak_usage,
        MIN(usage_kwh) as min_usage,
        SUM(usage_kwh) as total_usage,
        COUNT(*) as reading_count
      FROM energy_consumption_readings
      WHERE meter_id = $1
    `, [id]);

    res.json({
      meter_id: id,
      count: result.rowCount,
      stats: statsResult.rows[0],
      readings: result.rows
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch readings', message: error.message });
  }
});

// ============================================
// METER READINGS (Legacy endpoint with real data)
// ============================================

app.get('/api/energy/meter/readings', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT sm.id, sm.location, sm.meter_type, sm.zone_id,
        COALESCE((SELECT usage_kwh FROM energy_consumption_readings WHERE meter_id = sm.id ORDER BY timestamp DESC LIMIT 1), 0) as current_usage,
        COALESCE((SELECT SUM(usage_kwh) FROM energy_consumption_readings WHERE meter_id = sm.id AND timestamp > NOW() - INTERVAL '24 hours'), 0) as daily_total,
        sm.last_reading as last_read
      FROM smart_meters sm
      WHERE sm.status = 'active'
      ORDER BY sm.meter_type, sm.id
      LIMIT 10
    `);

    const statsResult = await pool.query(`
      SELECT COUNT(*) as total_meters,
        COUNT(*) FILTER (WHERE status = 'active') as active
      FROM smart_meters
    `);

    res.json({
      totalMeters: parseInt(statsResult.rows[0].total_meters),
      active: parseInt(statsResult.rows[0].active),
      readings: result.rows,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch meter readings', message: error.message });
  }
});

app.post('/api/energy/meter/reading', async (req, res) => {
  try {
    const { meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type } = req.body;

    if (!meter_id || usage_kwh === undefined) {
      return res.status(400).json({ error: 'meter_id and usage_kwh are required' });
    }

    // Validate meter exists
    const meterCheck = await pool.query('SELECT id, zone_id FROM smart_meters WHERE id = $1', [meter_id]);
    if (meterCheck.rowCount === 0) return res.status(404).json({ error: 'Meter not found' });

    // Save reading
    const readingResult = await pool.query(
      `INSERT INTO energy_consumption_readings 
       (meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz || 60.00, demand_kw, reading_type || 'actual']
    );

    // Update meter's current reading and timestamp
    await pool.query(
      `UPDATE smart_meters 
       SET current_reading_kwh = current_reading_kwh + $1,
           last_reading = NOW()
       WHERE id = $2`,
      [usage_kwh, meter_id]
    );

    res.status(201).json({
      success: true,
      reading: readingResult.rows[0],
      message: 'Meter reading recorded successfully'
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to record reading', message: error.message });
  }
});

// ============================================
// CONSUMPTION DASHBOARD
// ============================================

app.get('/api/energy/consumption', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COALESCE(SUM(current_reading_kwh), 0) as current_total_kwh,
        MAX(gl.current_load_mw) as peak_today,
        AVG(gl.current_load_mw)::numeric(8,2) as average_load_mw,
        COUNT(DISTINCT sm.id) as active_meters
      FROM smart_meters sm
      LEFT JOIN grid_load gl ON sm.zone_id = gl.zone_id
      WHERE sm.status = 'active'
    `);

    const hourlyResult = await pool.query(`
      SELECT 
        DATE_TRUNC('hour', timestamp) as hour,
        SUM(usage_kwh)::numeric(10,2) as total_usage
      FROM energy_consumption_readings
      WHERE timestamp > NOW() - INTERVAL '8 hours'
      GROUP BY DATE_TRUNC('hour', timestamp)
      ORDER BY hour
    `);

    const stats = result.rows[0];
    const trend = hourlyResult.rows.length >= 2 
      ? (hourlyResult.rows[hourlyResult.rows.length - 1].total_usage > hourlyResult.rows[hourlyResult.rows.length - 2].total_usage ? 'increasing' : 'decreasing')
      : 'stable';

    res.json({
      currentTotal: parseFloat(stats.current_total_kwh),
      peakToday: parseFloat(stats.peak_today || 0),
      averageUsage: parseFloat(stats.average_load_mw || 0),
      trend,
      percentageOfPeak: stats.peak_today > 0 ? Math.round((stats.average_load_mw / stats.peak_today) * 100) : 0,
      lastUpdate: new Date().toISOString(),
      hourlyHistory: hourlyResult.rows.map(r => parseFloat(r.total_usage))
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch consumption data', message: error.message });
  }
});

// ============================================
// GRID LOAD MONITORING
// ============================================

app.get('/api/energy/grid/load', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        z.name as zone_name,
        gl.*,
        ROUND((gl.current_load_mw / gl.capacity_mw * 100)::numeric, 1) as load_percentage
      FROM grid_load gl
      JOIN energy_zones z ON gl.zone_id = z.id
      ORDER BY gl.current_load_mw DESC
    `);

    const overallResult = await pool.query(`
      SELECT 
        SUM(current_load_mw)::numeric(8,2) as total_load,
        SUM(capacity_mw)::numeric(8,2) as total_capacity,
        AVG(reserve_margin)::numeric(5,2) as avg_reserve
      FROM grid_load
    `);

    const overall = overallResult.rows[0];
    const loadPercentage = overall.total_capacity > 0 
      ? (overall.total_load / overall.total_capacity * 100).toFixed(1) 
      : 0;

    res.json({
      currentLoad: parseFloat(overall.total_load),
      capacity: parseFloat(overall.total_capacity),
      status: loadPercentage > 85 ? 'critical' : loadPercentage > 70 ? 'warning' : 'normal',
      reserveMargin: parseFloat(overall.avg_reserve || 0),
      loadPercentage: parseFloat(loadPercentage),
      zones: result.rows,
      forecastNextHour: (parseFloat(overall.total_load) + (Math.random() * 5 - 2.5)).toFixed(1),
      updated: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch grid load', message: error.message });
  }
});

// ============================================
// RENEWABLE ENERGY
// ============================================

app.get('/api/energy/renewable', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT source_type,
        SUM(capacity_kw)::numeric(10,2) as total_capacity,
        SUM(current_output_kw)::numeric(10,2) as total_output,
        AVG(efficiency_percent)::numeric(5,2) as avg_efficiency
      FROM renewable_energy_sources
      WHERE status = 'active'
      GROUP BY source_type
    `);

    const sourcesResult = await pool.query(`
      SELECT * FROM renewable_energy_sources
      WHERE status = 'active'
      ORDER BY source_type, name
    `);

    const totalCapacity = result.rows.reduce((sum, r) => sum + parseFloat(r.total_capacity), 0);
    const totalOutput = result.rows.reduce((sum, r) => sum + parseFloat(r.total_output), 0);

    const sources = {};
    result.rows.forEach(row => {
      sources[row.source_type] = {
        currentOutput: parseFloat(row.total_output),
        capacity: parseFloat(row.total_capacity),
        efficiency: parseFloat(row.avg_efficiency) / 100,
        sources: sourcesResult.rows.filter(s => s.source_type === row.source_type)
      };
    });

    // Calculate percentage of total grid load
    const gridResult = await pool.query(`SELECT SUM(current_load_mw) as total_load FROM grid_load`);
    const totalGridLoad = parseFloat(gridResult.rows[0]?.total_load || 0) * 1000; // Convert MW to kW

    res.json({
      ...sources,
      totalRenewable: parseFloat(totalOutput.toFixed(1)),
      totalCapacity: parseFloat(totalCapacity.toFixed(1)),
      percentageOfTotal: totalGridLoad > 0 ? parseFloat((totalOutput / totalGridLoad * 100).toFixed(1)) : 0,
      sources: sourcesResult.rows,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch renewable data', message: error.message });
  }
});

app.post('/api/energy/renewable/reading', async (req, res) => {
  try {
    const { source_id, output_kw, efficiency_percent, weather_conditions } = req.body;

    if (!source_id || output_kw === undefined) {
      return res.status(400).json({ error: 'source_id and output_kw are required' });
    }

    const sourceCheck = await pool.query('SELECT id FROM renewable_energy_sources WHERE id = $1', [source_id]);
    if (sourceCheck.rowCount === 0) return res.status(404).json({ error: 'Renewable source not found' });

    // Log output history
    const historyResult = await pool.query(
      `INSERT INTO renewable_output_history (source_id, output_kw, efficiency_percent, weather_conditions)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [source_id, output_kw, efficiency_percent, weather_conditions]
    );

    // Update current output
    await pool.query(
      `UPDATE renewable_energy_sources 
       SET current_output_kw = $1,
           efficiency_percent = COALESCE($2, efficiency_percent),
           last_updated = NOW()
       WHERE id = $3`,
      [output_kw, efficiency_percent, source_id]
    );

    res.status(201).json({
      success: true,
      reading: historyResult.rows[0],
      message: 'Renewable output recorded'
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to record renewable output', message: error.message });
  }
});

// ============================================
// DEMAND RESPONSE
// ============================================

app.get('/api/energy/demand', async (req, res) => {
  try {
    const { status } = req.query;
    let query = `
      SELECT dre.*, z.name as zone_name,
        ROUND((dre.actual_reduction_mw / NULLIF(dre.target_reduction_mw, 0) * 100)::numeric, 1) as reduction_percentage
      FROM demand_response_events dre
      JOIN energy_zones z ON dre.zone_id = z.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;

    if (status) {
      query += ` AND dre.status = $${++paramCount}`;
      params.push(status);
    }

    query += ' ORDER BY dre.start_time DESC';

    const result = await pool.query(query, params);

    const statsResult = await pool.query(`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'active') as active_events,
        COUNT(*) FILTER (WHERE status = 'scheduled') as scheduled_events,
        COALESCE(SUM(participating_meters), 0) as total_participants,
        COALESCE(SUM(actual_reduction_mw), 0) as total_reduction
      FROM demand_response_events
    `);

    const events = result.rows;
    const activeEvents = events.filter(e => e.status === 'active');

    res.json({
      activeEvents: parseInt(statsResult.rows[0].active_events),
      scheduledEvents: parseInt(statsResult.rows[0].scheduled_events),
      currentLevel: activeEvents.length > 2 ? 'high' : activeEvents.length > 0 ? 'moderate' : 'low',
      participatingCustomers: parseInt(statsResult.rows[0].total_participants),
      loadReductionTarget: parseFloat(activeEvents.reduce((sum, e) => sum + parseFloat(e.target_reduction_mw || 0), 0).toFixed(1)),
      currentReduction: parseFloat(statsResult.rows[0].total_reduction),
      events: events,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch demand response data', message: error.message });
  }
});

app.get('/api/energy/demand/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const result = await pool.query(`
      SELECT dre.*, z.name as zone_name
      FROM demand_response_events dre
      JOIN energy_zones z ON dre.zone_id = z.id
      WHERE dre.id = $1
    `, [id]);

    if (result.rowCount === 0) return res.status(404).json({ error: 'Demand response event not found' });

    // Get participants
    const participantsResult = await pool.query(`
      SELECT drp.*, sm.meter_type, sm.location
      FROM demand_response_participants drp
      JOIN smart_meters sm ON drp.meter_id = sm.id
      WHERE drp.event_id = $1
    `, [id]);

    res.json({
      ...result.rows[0],
      participants: participantsResult.rows
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch demand response event', message: error.message });
  }
});

app.post('/api/energy/demand', async (req, res) => {
  try {
    const { id, event_type, zone_id, start_time, end_time, target_reduction_mw, incentive_rate, description } = req.body;

    if (!id || !event_type || !zone_id || !start_time) {
      return res.status(400).json({ error: 'id, event_type, zone_id, and start_time are required' });
    }

    if (!['peak_shaving', 'frequency_regulation', 'emergency_curtailment', 'economic'].includes(event_type)) {
      return res.status(400).json({ error: 'Invalid event_type' });
    }

    const result = await pool.query(
      `INSERT INTO demand_response_events 
       (id, event_type, zone_id, status, start_time, end_time, target_reduction_mw, incentive_rate, description)
       VALUES ($1, $2, $3, 'scheduled', $4, $5, $6, $7, $8)
       RETURNING *`,
      [id, event_type, zone_id, start_time, end_time, target_reduction_mw, incentive_rate, description]
    );

    res.status(201).json({ success: true, event: result.rows[0] });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'Event ID already exists' });
    res.status(500).json({ error: 'Failed to create demand response event', message: error.message });
  }
});

app.put('/api/energy/demand/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, actual_reduction_mw, participating_meters } = req.body;

    if (status && !['scheduled', 'active', 'completed', 'cancelled'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const result = await pool.query(
      `UPDATE demand_response_events 
       SET status = COALESCE($1, status),
           actual_reduction_mw = COALESCE($2, actual_reduction_mw),
           participating_meters = COALESCE($3, participating_meters),
           updated_at = NOW()
       WHERE id = $4
       RETURNING *`,
      [status, actual_reduction_mw, participating_meters, id]
    );

    if (result.rowCount === 0) return res.status(404).json({ error: 'Event not found' });
    res.json({ success: true, event: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update demand response event', message: error.message });
  }
});

// ============================================
// CARBON FOOTPRINT
// ============================================

app.get('/api/energy/carbon', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT cf.*, z.name as zone_name
      FROM carbon_footprint cf
      JOIN energy_zones z ON cf.zone_id = z.id
      ORDER BY cf.timestamp DESC
      LIMIT 10
    `);

    const overallResult = await pool.query(`
      SELECT 
        AVG(intensity_gco2_per_kwh)::numeric(8,2) as avg_intensity,
        SUM(total_emissions_kgco2)::numeric(12,2) as total_emissions,
        AVG(renewable_percentage)::numeric(5,2) as avg_renewable,
        AVG(target_intensity)::numeric(8,2) as avg_target
      FROM carbon_footprint
      WHERE timestamp > NOW() - INTERVAL '24 hours'
    `);

    const overall = overallResult.rows[0];
    const avgIntensity = parseFloat(overall.avg_intensity || 0);
    const avgTarget = parseFloat(overall.avg_target || 0);

    // Get weekly history
    const historyResult = await pool.query(`
      SELECT DATE(timestamp) as date, AVG(intensity_gco2_per_kwh)::numeric(8,2) as intensity
      FROM carbon_footprint
      WHERE timestamp > NOW() - INTERVAL '7 days'
      GROUP BY DATE(timestamp)
      ORDER BY date
    `);

    res.json({
      currentIntensity: avgIntensity,
      dailyTotal: parseFloat(overall.total_emissions || 0),
      targetIntensity: avgTarget,
      trend: avgIntensity < avgTarget ? 'decreasing' : avgIntensity > avgTarget * 1.1 ? 'increasing' : 'stable',
      renewablePercentage: parseFloat(overall.avg_renewable || 0),
      weeklyHistory: historyResult.rows.map(r => parseFloat(r.intensity)),
      zones: result.rows,
      updated: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch carbon data', message: error.message });
  }
});

// ============================================
// LOAD FORECASTING
// ============================================

app.get('/api/energy/forecast', async (req, res) => {
  try {
    const { zone_id, hours = 24 } = req.query;

    const queryParams = [];
    let query = `
      SELECT lf.*, z.name as zone_name
      FROM load_forecasts lf
      JOIN energy_zones z ON lf.zone_id = z.id
      WHERE lf.forecast_hour > NOW()
      AND lf.forecast_hour < NOW() + INTERVAL '1 hour' * $1
    `;
    queryParams.push(parseInt(hours) || 24);

    if (zone_id) {
      query += ` AND lf.zone_id = $2`;
      queryParams.push(zone_id);
    }

    query += ' ORDER BY lf.forecast_hour';

    const result = await pool.query(query, queryParams);

    const forecasts = result.rows.map(row => ({
      hour: new Date(row.forecast_hour).getHours() + ':00',
      predictedLoad: parseFloat(row.predicted_load_mw),
      confidence: parseFloat(row.confidence_percent),
      trend: row.predicted_load_mw > 200 ? 'peak' : row.predicted_load_mw > 150 ? 'moderate' : 'low'
    }));

    const peakPrediction = forecasts.length > 0 
      ? forecasts.reduce((max, f) => f.predictedLoad > max.predictedLoad ? f : max, forecasts[0])
      : null;

    res.json({
      forecastPeriod: `${hours} hours`,
      peakPrediction: peakPrediction ? {
        time: peakPrediction.hour,
        load: peakPrediction.predictedLoad,
        probability: peakPrediction.confidence / 100
      } : null,
      recommendations: [
        'Schedule heavy industrial processes after 22:00',
        'Activate demand response events between 17:00-19:00',
        'Increase renewable energy storage discharge during peak hours'
      ],
      hourlyData: forecasts,
      generatedAt: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch forecasts', message: error.message });
  }
});

app.post('/api/energy/forecast', async (req, res) => {
  try {
    const { zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor } = req.body;

    if (!zone_id || !forecast_hour || predicted_load_mw === undefined) {
      return res.status(400).json({ error: 'zone_id, forecast_hour, and predicted_load_mw are required' });
    }

    const result = await pool.query(
      `INSERT INTO load_forecasts 
       (zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor, model_version)
       VALUES ($1, $2, $3, $4, $5, 'v2.1')
       RETURNING *`,
      [zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor]
    );

    res.status(201).json({ success: true, forecast: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to create forecast', message: error.message });
  }
});

// ============================================
// ENERGY ALERTS
// ============================================

app.get('/api/energy/alerts', async (req, res) => {
  try {
    const { status, severity, type } = req.query;
    let query = `
      SELECT ea.*, z.name as zone_name
      FROM energy_alerts ea
      LEFT JOIN energy_zones z ON ea.zone_id = z.id
      WHERE 1=1
    `;
    const params = [];
    let paramCount = 0;

    if (status) {
      query += ` AND ea.status = $${++paramCount}`;
      params.push(status);
    }
    if (severity) {
      query += ` AND ea.severity = $${++paramCount}`;
      params.push(severity);
    }
    if (type) {
      query += ` AND ea.alert_type = $${++paramCount}`;
      params.push(type);
    }

    query += ' ORDER BY ea.created_at DESC';

    const result = await pool.query(query, params);

    const statsResult = await pool.query(`
      SELECT 
        COUNT(*) FILTER (WHERE status = 'active') as active,
        COUNT(*) FILTER (WHERE severity = 'critical') as critical,
        COUNT(*) FILTER (WHERE severity = 'high') as high
      FROM energy_alerts
    `);

    res.json({
      count: result.rowCount,
      stats: statsResult.rows[0],
      alerts: result.rows,
      lastUpdate: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch alerts', message: error.message });
  }
});

app.put('/api/energy/alerts/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status, acknowledged_by } = req.body;

    if (status && !['active', 'acknowledged', 'resolved'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status. Must be: active, acknowledged, resolved' });
    }

    const result = await pool.query(
      `UPDATE energy_alerts 
       SET status = COALESCE($1, status),
           acknowledged_by = COALESCE($2, acknowledged_by),
           resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
       WHERE id = $3
       RETURNING *`,
      [status, acknowledged_by, id]
    );

    if (result.rowCount === 0) return res.status(404).json({ error: 'Alert not found' });
    res.json({ success: true, alert: result.rows[0] });
  } catch (error) {
    res.status(500).json({ error: 'Failed to update alert', message: error.message });
  }
});

// ============================================
// SERVER STARTUP
// ============================================

const PORT = process.env.PORT || 3002;

app.listen(PORT, () => {
  console.log(`⚡ Energy Monitoring Service running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/energy/status`);
  console.log(`   Database: PostgreSQL`);
  console.log(`   Systems: Smart Meters, Grid Load, Renewables, Demand Response`);
});
