const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getRenewable = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT source_type,
      SUM(capacity_kw)::numeric(10,2) as total_capacity,
      SUM(current_output_kw)::numeric(10,2) as total_output,
      AVG(efficiency_percent)::numeric(5,2) as avg_efficiency
    FROM renewable_energy_sources
    WHERE status = 'active'
    GROUP BY source_type
  `);

  const sourcesResult = await query(`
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

  const gridResult = await query(`SELECT SUM(current_load_mw) as total_load FROM grid_load`);
  const totalGridLoad = parseFloat(gridResult.rows[0]?.total_load || 0) * 1000;

  res.success({
    ...sources,
    totalRenewable: parseFloat(totalOutput.toFixed(1)),
    totalCapacity: parseFloat(totalCapacity.toFixed(1)),
    percentageOfTotal: totalGridLoad > 0 ? parseFloat((totalOutput / totalGridLoad * 100).toFixed(1)) : 0,
    sources: sourcesResult.rows,
    lastUpdate: new Date().toISOString()
  });
});

const renewableReadingSchema = Joi.object({
  source_id: Joi.string().required(),
  output_kw: Joi.number().min(0).required(),
  efficiency_percent: Joi.number().min(0).max(100).optional(),
  weather_conditions: Joi.string().max(500).optional()
});

const recordRenewableReading = asyncHandler(async (req, res) => {
  const { source_id, output_kw, efficiency_percent, weather_conditions } = req.body;

  const sourceCheck = await query('SELECT id FROM renewable_energy_sources WHERE id = $1', [source_id]);
  if (sourceCheck.rowCount === 0) return res.error('Renewable source not found', 404);

  const historyResult = await query(
    `INSERT INTO renewable_output_history (source_id, output_kw, efficiency_percent, weather_conditions)
     VALUES ($1, $2, $3, $4)
     RETURNING *`,
    [source_id, output_kw, efficiency_percent, weather_conditions]
  );

  await query(
    `UPDATE renewable_energy_sources 
     SET current_output_kw = $1,
         efficiency_percent = COALESCE($2, efficiency_percent),
         last_updated = NOW()
     WHERE id = $3`,
    [output_kw, efficiency_percent, source_id]
  );

  res.created({
    reading: historyResult.rows[0],
    message: 'Renewable output recorded'
  });
});

module.exports = { getRenewable, recordRenewableReading, renewableReadingSchema };