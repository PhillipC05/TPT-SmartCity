const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getMeters = asyncHandler(async (req, res) => {
  const { zone_id, type, status } = req.query;
  let queryStr = `
    SELECT sm.*, z.name as zone_name
    FROM smart_meters sm
    JOIN energy_zones z ON sm.zone_id = z.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (zone_id) {
    queryStr += ` AND sm.zone_id = $${++paramCount}`;
    params.push(zone_id);
  }
  if (type) {
    queryStr += ` AND sm.meter_type = $${++paramCount}`;
    params.push(type);
  }
  if (status) {
    queryStr += ` AND sm.status = $${++paramCount}`;
    params.push(status);
  }

  queryStr += ' ORDER BY sm.meter_type, sm.id';

  const result = await query(queryStr, params);

  const statsResult = await query(`
    SELECT 
      COUNT(*) as total,
      COUNT(*) FILTER (WHERE status = 'active') as active,
      COUNT(*) FILTER (WHERE meter_type = 'residential') as residential,
      COUNT(*) FILTER (WHERE meter_type = 'commercial') as commercial,
      COUNT(*) FILTER (WHERE meter_type = 'industrial') as industrial,
      COALESCE(SUM(current_reading_kwh), 0) as total_readings
    FROM smart_meters
  `);

  res.success({
    count: result.rowCount,
    stats: statsResult.rows[0],
    meters: result.rows,
    lastUpdate: new Date().toISOString()
  });
});

const getMeterById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
    SELECT sm.*, z.name as zone_name
    FROM smart_meters sm
    JOIN energy_zones z ON sm.zone_id = z.id
    WHERE sm.id = $1
  `, [id]);

  if (result.rowCount === 0) return res.error('Meter not found', 404);

  const readingResult = await query(`
    SELECT * FROM energy_consumption_readings
    WHERE meter_id = $1
    ORDER BY timestamp DESC
    LIMIT 1
  `, [id]);

  const meter = result.rows[0];
  meter.latest_reading = readingResult.rows[0] || null;

  res.success(meter);
});

const createMeterSchema = Joi.object({
  id: Joi.string().required(),
  zone_id: Joi.string().required(),
  meter_type: Joi.string().valid('residential', 'commercial', 'industrial').required(),
  location: Joi.string().max(500).required(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  peak_capacity_kw: Joi.number().min(0).optional(),
  voltage_rating: Joi.number().min(0).optional()
});

const createMeter = asyncHandler(async (req, res) => {
  const { id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating } = req.body;

  const result = await query(
    `INSERT INTO smart_meters (id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active')
     RETURNING *`,
    [id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating]
  );

  res.created({ meter: result.rows[0] });
});

const updateMeterSchema = Joi.object({
  status: Joi.string().valid('active', 'inactive', 'maintenance').optional(),
  location: Joi.string().max(500).optional(),
  peak_capacity_kw: Joi.number().min(0).optional(),
  current_reading_kwh: Joi.number().min(0).optional()
});

const updateMeter = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, location, peak_capacity_kw, current_reading_kwh } = req.body;

  const result = await query(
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

  if (result.rowCount === 0) return res.error('Meter not found', 404);
  res.success({ meter: result.rows[0] });
});

const getMeterReadings = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { limit = 100, hours } = req.query;

  let queryStr = `
    SELECT * FROM energy_consumption_readings
    WHERE meter_id = $1
  `;
  const params = [id];

  if (hours) {
    queryStr += ` AND timestamp > NOW() - INTERVAL '1 hour' * $${params.length + 1}`;
    params.push(parseInt(hours));
  }

  queryStr += ` ORDER BY timestamp DESC LIMIT $${params.length + 1}`;
  params.push(parseInt(limit));

  const result = await query(queryStr, params);

  const statsResult = await query(`
    SELECT 
      AVG(usage_kwh)::numeric(10,4) as avg_usage,
      MAX(usage_kwh) as peak_usage,
      MIN(usage_kwh) as min_usage,
      SUM(usage_kwh) as total_usage,
      COUNT(*) as reading_count
    FROM energy_consumption_readings
    WHERE meter_id = $1
  `, [id]);

  res.success({
    meter_id: id,
    count: result.rowCount,
    stats: statsResult.rows[0],
    readings: result.rows
  });
});

const getLegacyReadings = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT sm.id, sm.location, sm.meter_type, sm.zone_id,
      COALESCE((SELECT usage_kwh FROM energy_consumption_readings WHERE meter_id = sm.id ORDER BY timestamp DESC LIMIT 1), 0) as current_usage,
      COALESCE((SELECT SUM(usage_kwh) FROM energy_consumption_readings WHERE meter_id = sm.id AND timestamp > NOW() - INTERVAL '24 hours'), 0) as daily_total,
      sm.last_reading as last_read
    FROM smart_meters sm
    WHERE sm.status = 'active'
    ORDER BY sm.meter_type, sm.id
    LIMIT 10
  `);

  const statsResult = await query(`
    SELECT COUNT(*) as total_meters,
      COUNT(*) FILTER (WHERE status = 'active') as active
    FROM smart_meters
  `);

  res.success({
    totalMeters: parseInt(statsResult.rows[0].total_meters),
    active: parseInt(statsResult.rows[0].active),
    readings: result.rows,
    generatedAt: new Date().toISOString()
  });
});

const meterReadingSchema = Joi.object({
  meter_id: Joi.string().required(),
  usage_kwh: Joi.number().min(0).required(),
  voltage: Joi.number().optional(),
  current_amps: Joi.number().optional(),
  power_factor: Joi.number().min(0).max(1).optional(),
  frequency_hz: Joi.number().optional(),
  demand_kw: Joi.number().optional(),
  reading_type: Joi.string().valid('actual', 'estimated', 'substitute').optional()
});

const recordMeterReading = asyncHandler(async (req, res) => {
  const { meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type } = req.body;

  const meterCheck = await query('SELECT id, zone_id FROM smart_meters WHERE id = $1', [meter_id]);
  if (meterCheck.rowCount === 0) return res.error('Meter not found', 404);

  const readingResult = await query(
    `INSERT INTO energy_consumption_readings 
     (meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING *`,
    [meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz || 60.00, demand_kw, reading_type || 'actual']
  );

  await query(
    `UPDATE smart_meters 
     SET current_reading_kwh = current_reading_kwh + $1,
         last_reading = NOW()
     WHERE id = $2`,
    [usage_kwh, meter_id]
  );

  res.created({
    reading: readingResult.rows[0],
    message: 'Meter reading recorded successfully'
  });
});

module.exports = {
  getMeters,
  getMeterById,
  createMeter,
  createMeterSchema,
  updateMeter,
  updateMeterSchema,
  getMeterReadings,
  getLegacyReadings,
  recordMeterReading,
  meterReadingSchema
};