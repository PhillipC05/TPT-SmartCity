const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getParkingLots = asyncHandler(async (req, res) => {
  const result = await query(`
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
  res.success({ count: result.rowCount, lots: result.rows });
});

const getParkingLotById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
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
  if (result.rowCount === 0) return res.error('Parking lot not found', 404);
  res.success(result.rows[0]);
});

const createParkingLotSchema = Joi.object({
  id: Joi.string().required(),
  name: Joi.string().max(200).required(),
  address: Joi.string().max(500).optional().allow(null, ''),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  zone: Joi.string().max(50).optional(),
  total_capacity: Joi.number().integer().min(1).required(),
  vehicle_types_allowed: Joi.array().items(Joi.string()).optional(),
  lot_type: Joi.string().max(50).optional()
});

const createParkingLot = asyncHandler(async (req, res) => {
  const { id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed, lot_type } = req.body;

  const result = await query(
    `INSERT INTO parking_lots (id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed, lot_type)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
     RETURNING *`,
    [id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed || ['car'], lot_type || 'surface']
  );

  res.created({ lot: result.rows[0] });
});

const getParkingSpaces = asyncHandler(async (req, res) => {
  const { lot_id, status, type } = req.query;
  let queryStr = `
    SELECT ps.*, pl.name as lot_name
    FROM parking_spaces ps
    JOIN parking_lots pl ON ps.lot_id = pl.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (lot_id) {
    queryStr += ` AND ps.lot_id = $${++paramCount}`;
    params.push(lot_id);
  }
  if (status) {
    queryStr += ` AND ps.status = $${++paramCount}`;
    params.push(status);
  }
  if (type) {
    queryStr += ` AND ps.space_type = $${++paramCount}`;
    params.push(type);
  }

  queryStr += ' ORDER BY pl.name, ps.space_number';

  const result = await query(queryStr, params);
  res.success({ count: result.rowCount, spaces: result.rows });
});

const updateSpaceSchema = Joi.object({
  status: Joi.string().valid('available', 'occupied', 'reserved', 'maintenance', 'out_of_order').required(),
  vehicle_type: Joi.string().max(50).optional(),
  license_plate: Joi.string().max(20).optional()
});

const updateParkingSpaceStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, vehicle_type, license_plate } = req.body;

  const result = await query(
    `UPDATE parking_spaces 
     SET status = $1, last_status_change = NOW()
     WHERE id = $2
     RETURNING *`,
    [status, id]
  );

  if (result.rowCount === 0) return res.error('Parking space not found', 404);

  await query(
    `INSERT INTO parking_occupancy_log (space_id, lot_id, status, vehicle_type, license_plate)
     VALUES ($1, $2, $3, $4, $5)`,
    [id, result.rows[0].lot_id, status, vehicle_type, license_plate]
  );

  res.success({ space: result.rows[0] });
});

const getParkingLegacy = asyncHandler(async (req, res) => {
  const result = await query(`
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

  res.success({
    totalCapacity: lots.reduce((sum, lot) => sum + lot.capacity, 0),
    totalOccupied: lots.reduce((sum, lot) => sum + lot.occupied, 0),
    lots: lots,
    lastUpdate: new Date().toISOString()
  });
});

module.exports = {
  getParkingLots,
  getParkingLotById,
  createParkingLot,
  createParkingLotSchema,
  getParkingSpaces,
  updateParkingSpaceStatus,
  updateSpaceSchema,
  getParkingLegacy
};