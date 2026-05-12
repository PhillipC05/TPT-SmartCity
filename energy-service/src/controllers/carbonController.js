const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const getCarbon = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT cf.*, z.name as zone_name
    FROM carbon_footprint cf
    JOIN energy_zones z ON cf.zone_id = z.id
    ORDER BY cf.timestamp DESC
    LIMIT 10
  `);

  const overallResult = await query(`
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

  const historyResult = await query(`
    SELECT DATE(timestamp) as date, AVG(intensity_gco2_per_kwh)::numeric(8,2) as intensity
    FROM carbon_footprint
    WHERE timestamp > NOW() - INTERVAL '7 days'
    GROUP BY DATE(timestamp)
    ORDER BY date
  `);

  res.success({
    currentIntensity: avgIntensity,
    dailyTotal: parseFloat(overall.total_emissions || 0),
    targetIntensity: avgTarget,
    trend: avgIntensity < avgTarget ? 'decreasing' : avgIntensity > avgTarget * 1.1 ? 'increasing' : 'stable',
    renewablePercentage: parseFloat(overall.avg_renewable || 0),
    weeklyHistory: historyResult.rows.map(r => parseFloat(r.intensity)),
    zones: result.rows,
    updated: new Date().toISOString()
  });
});

module.exports = { getCarbon };