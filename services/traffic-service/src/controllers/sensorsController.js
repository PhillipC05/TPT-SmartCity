const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getSensors = asyncHandler(async (req, res) => {
  const { intersection_id, status, type } = req.query;
  let queryStr = `
    SELECT ts.*, i.name as intersection_name
    FROM traffic_sensors ts
    JOIN intersections i ON ts.intersection_id = i.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (intersection_id) {
    queryStr += ` AND ts.intersection_id = $${++paramCount}`;
    params.push(intersection_id);
  }
  if (status) {
    queryStr += ` AND ts.status = $${++paramCount}`;
    params.push(status);
  }
  if (type) {
    queryStr += ` AND ts.type = $${++paramCount}`;
    params.push(type);
  }

  queryStr += ' ORDER BY i.name, ts.lane';
  const result = await query(queryStr, params);
  res.success({ count: result.rowCount, sensors: result.rows });
});

const createSensorSchema = Joi.object({
  id: Joi.string().required(),
  intersection_id: Joi.string().required(),
  type: Joi.string().max(50).required(),
  lane: Joi.string().max(50).required(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional()
});

const createSensor = asyncHandler(async (req, res) => {
  const { id, intersection_id, type, lane, latitude, longitude } = req.body;

  const result = await query(
    `INSERT INTO traffic_sensors (id, intersection_id, type, lane, latitude, longitude, status)
     VALUES ($1, $2, $3, $4, $5, $6, 'active')
     RETURNING *`,
    [id, intersection_id, type, lane, latitude, longitude]
  );

  res.created({ sensor: result.rows[0] });
});

const sensorReadingSchema = Joi.object({
  sensor_id: Joi.string().required(),
  vehicle_count: Joi.number().integer().min(0).optional(),
  average_speed: Joi.number().min(0).optional(),
  occupancy_percent: Joi.number().min(0).max(100).optional()
});

const recordSensorReading = asyncHandler(async (req, res) => {
  const { sensor_id, vehicle_count, average_speed, occupancy_percent } = req.body;

  const sensorCheck = await query('SELECT id FROM traffic_sensors WHERE id = $1', [sensor_id]);
  if (sensorCheck.rowCount === 0) return res.error('Sensor not found', 404);

  const readingResult = await query(
    `INSERT INTO traffic_sensor_readings (sensor_id, vehicle_count, average_speed, occupancy_percent)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [sensor_id, vehicle_count || 0, average_speed, occupancy_percent]
  );

  await query('UPDATE traffic_sensors SET last_reading = NOW() WHERE id = $1', [sensor_id]);

  const sensorInfo = await query('SELECT intersection_id FROM traffic_sensors WHERE id = $1', [sensor_id]);
  const intersectionId = sensorInfo.rows[0]?.intersection_id;

  if (intersectionId) {
    const congestion = occupancy_percent > 85 ? 'critical' : occupancy_percent > 70 ? 'heavy' : occupancy_percent > 40 ? 'moderate' : 'light';
    await query(
      `INSERT INTO traffic_flow (intersection_id, vehicle_count, average_speed, congestion_level)
       VALUES ($1, $2, $3, $4)`,
      [intersectionId, vehicle_count, average_speed, congestion]
    );
  }

  res.created({
    reading: readingResult.rows[0],
    message: 'Sensor reading recorded'
  });
});

const getSensorReadings = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { limit = 100 } = req.query;

  const result = await query(
    `SELECT * FROM traffic_sensor_readings 
     WHERE sensor_id = $1 
     ORDER BY timestamp DESC 
     LIMIT $2`,
    [id, parseInt(limit)]
  );

  res.success({ sensor_id: id, count: result.rowCount, readings: result.rows });
});

module.exports = {
  getSensors,
  createSensor,
  createSensorSchema,
  recordSensorReading,
  sensorReadingSchema,
  getSensorReadings
};