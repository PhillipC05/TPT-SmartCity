const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

// Routes
const getTransitRoutes = asyncHandler(async (req, res) => {
  const result = await query(`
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
  res.success({ count: result.rowCount, routes: result.rows });
});

const getTransitRouteById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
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
  if (result.rowCount === 0) return res.error('Route not found', 404);
  res.success(result.rows[0]);
});

const createRouteSchema = Joi.object({
  id: Joi.string().required(),
  name: Joi.string().max(200).required(),
  route_number: Joi.string().max(20).required(),
  color: Joi.string().max(20).optional(),
  type: Joi.string().max(50).optional(),
  start_stop_id: Joi.string().optional().allow(null, ''),
  end_stop_id: Joi.string().optional().allow(null, ''),
  total_distance_km: Joi.number().min(0).optional(),
  average_duration_minutes: Joi.number().integer().min(0).optional(),
  fare: Joi.number().min(0).optional()
});

const createTransitRoute = asyncHandler(async (req, res) => {
  const { id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare } = req.body;

  const result = await query(
    `INSERT INTO transit_routes (id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
     RETURNING *`,
    [id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare]
  );

  res.created({ route: result.rows[0] });
});

// Stops
const getTransitStops = asyncHandler(async (req, res) => {
  const { route_id, zone } = req.query;
  let queryStr = 'SELECT * FROM transit_stops WHERE 1=1';
  const params = [];
  let paramCount = 0;

  if (route_id) {
    queryStr = `
      SELECT ts.*, rs.sequence_order, rs.distance_from_start
      FROM transit_stops ts
      JOIN route_stops rs ON ts.id = rs.stop_id
      WHERE rs.route_id = $1
      ORDER BY rs.sequence_order
    `;
    params.push(route_id);
  } else {
    if (zone) {
      queryStr += ` AND zone = $${++paramCount}`;
      params.push(zone);
    }
    queryStr += ' ORDER BY name';
  }

  const result = await query(queryStr, params);
  res.success({ count: result.rowCount, stops: result.rows });
});

const createStopSchema = Joi.object({
  id: Joi.string().required(),
  name: Joi.string().max(200).required(),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  zone: Joi.string().max(50).optional(),
  facilities: Joi.array().items(Joi.string()).optional()
});

const createTransitStop = asyncHandler(async (req, res) => {
  const { id, name, latitude, longitude, zone, facilities } = req.body;

  const result = await query(
    `INSERT INTO transit_stops (id, name, latitude, longitude, zone, facilities, is_accessible)
     VALUES ($1, $2, $3, $4, $5, $6, $7)
     RETURNING *`,
    [id, name, latitude, longitude, zone, JSON.stringify(facilities || {}), true]
  );

  res.created({ stop: result.rows[0] });
});

// Vehicles
const getTransitVehicles = asyncHandler(async (req, res) => {
  const { route_id, status } = req.query;
  let queryStr = `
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
    queryStr += ` AND tv.route_id = $${++paramCount}`;
    params.push(route_id);
  }
  if (status) {
    queryStr += ` AND tv.status = $${++paramCount}`;
    params.push(status);
  }

  queryStr += ' ORDER BY r.route_number, tv.id';

  const result = await query(queryStr, params);
  res.success({ count: result.rowCount, vehicles: result.rows, lastUpdate: new Date().toISOString() });
});

const getTransitVehicleById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
    SELECT tv.*, r.name as route_name, r.route_number, r.color as route_color,
      ts.name as next_stop_name
    FROM transit_vehicles tv
    JOIN transit_routes r ON tv.route_id = r.id
    LEFT JOIN transit_stops ts ON tv.next_stop_id = ts.id
    WHERE tv.id = $1
  `, [id]);
  if (result.rowCount === 0) return res.error('Vehicle not found', 404);
  res.success(result.rows[0]);
});

const vehicleLocationSchema = Joi.object({
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  speed: Joi.number().min(0).optional(),
  heading: Joi.number().min(0).max(360).optional(),
  next_stop_id: Joi.string().optional().allow(null, ''),
  eta_next_stop: Joi.date().iso().optional(),
  passenger_count: Joi.number().integer().min(0).optional()
});

const updateVehicleLocation = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { latitude, longitude, speed, heading, next_stop_id, eta_next_stop, passenger_count } = req.body;

  const result = await query(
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

  if (result.rowCount === 0) return res.error('Vehicle not found', 404);

  if (latitude && longitude) {
    await query(
      `INSERT INTO vehicle_position_history (vehicle_id, latitude, longitude, speed, heading, passenger_count)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [id, latitude, longitude, speed, heading, passenger_count]
    );
  }

  res.success({ vehicle: result.rows[0] });
});

// Legacy transit endpoint for backward compatibility
const getTransitLegacy = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT tv.*, r.name as route_name, r.route_number, r.color as route_color,
      ts.name as next_stop_name
    FROM transit_vehicles tv
    JOIN transit_routes r ON tv.route_id = r.id
    LEFT JOIN transit_stops ts ON tv.next_stop_id = ts.id
    WHERE tv.status = 'in_service'
    ORDER BY r.route_number
  `);
  res.success({ activeVehicles: result.rowCount, vehicles: result.rows, lastUpdate: new Date().toISOString() });
});

module.exports = {
  getTransitRoutes,
  getTransitRouteById,
  createTransitRoute,
  createRouteSchema,
  getTransitStops,
  createTransitStop,
  createStopSchema,
  getTransitVehicles,
  getTransitVehicleById,
  updateVehicleLocation,
  vehicleLocationSchema,
  getTransitLegacy
};