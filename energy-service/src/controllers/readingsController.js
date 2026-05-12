const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const getConsumption = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT 
      COALESCE(SUM(current_reading_kwh), 0) as current_total_kwh,
      MAX(gl.current_load_mw) as peak_today,
      AVG(gl.current_load_mw)::numeric(8,2) as average_load_mw,
      COUNT(DISTINCT sm.id) as active_meters
    FROM smart_meters sm
    LEFT JOIN grid_load gl ON sm.zone_id = gl.zone_id
    WHERE sm.status = 'active'
  `);

  const hourlyResult = await query(`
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

  res.success({
    currentTotal: parseFloat(stats.current_total_kwh),
    peakToday: parseFloat(stats.peak_today || 0),
    averageUsage: parseFloat(stats.average_load_mw || 0),
    trend,
    percentageOfPeak: stats.peak_today > 0 ? Math.round((stats.average_load_mw / stats.peak_today) * 100) : 0,
    lastUpdate: new Date().toISOString(),
    hourlyHistory: hourlyResult.rows.map(r => parseFloat(r.total_usage))
  });
});

module.exports = { getConsumption };