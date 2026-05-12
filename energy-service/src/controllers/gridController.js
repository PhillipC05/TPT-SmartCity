const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const getGridLoad = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT 
      z.name as zone_name,
      gl.*,
      ROUND((gl.current_load_mw / gl.capacity_mw * 100)::numeric, 1) as load_percentage
    FROM grid_load gl
    JOIN energy_zones z ON gl.zone_id = z.id
    ORDER BY gl.current_load_mw DESC
  `);

  const overallResult = await query(`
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

  res.success({
    currentLoad: parseFloat(overall.total_load),
    capacity: parseFloat(overall.total_capacity),
    status: loadPercentage > 85 ? 'critical' : loadPercentage > 70 ? 'warning' : 'normal',
    reserveMargin: parseFloat(overall.avg_reserve || 0),
    loadPercentage: parseFloat(loadPercentage),
    zones: result.rows,
    forecastNextHour: (parseFloat(overall.total_load) + (Math.random() * 5 - 2.5)).toFixed(1),
    updated: new Date().toISOString()
  });
});

module.exports = { getGridLoad };