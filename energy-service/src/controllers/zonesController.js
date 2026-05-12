const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const getZones = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT z.*,
      COUNT(DISTINCT sm.id) as active_meters,
      COALESCE(SUM(sm.current_reading_kwh), 0) as total_consumption_kwh
    FROM energy_zones z
    LEFT JOIN smart_meters sm ON z.id = sm.zone_id AND sm.status = 'active'
    GROUP BY z.id
    ORDER BY z.name
  `);
  res.success({ count: result.rowCount, zones: result.rows });
});

module.exports = { getZones };