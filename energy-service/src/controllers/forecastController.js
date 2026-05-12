const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getForecast = asyncHandler(async (req, res) => {
  const { zone_id, hours = 24 } = req.query;

  const queryParams = [];
  let queryStr = `
    SELECT lf.*, z.name as zone_name
    FROM load_forecasts lf
    JOIN energy_zones z ON lf.zone_id = z.id
    WHERE lf.forecast_hour > NOW()
    AND lf.forecast_hour < NOW() + INTERVAL '1 hour' * $1
  `;
  queryParams.push(parseInt(hours) || 24);

  if (zone_id) {
    queryStr += ` AND lf.zone_id = $2`;
    queryParams.push(zone_id);
  }

  queryStr += ' ORDER BY lf.forecast_hour';

  const result = await query(queryStr, queryParams);

  const forecasts = result.rows.map(row => ({
    hour: new Date(row.forecast_hour).getHours() + ':00',
    predictedLoad: parseFloat(row.predicted_load_mw),
    confidence: parseFloat(row.confidence_percent),
    trend: row.predicted_load_mw > 200 ? 'peak' : row.predicted_load_mw > 150 ? 'moderate' : 'low'
  }));

  const peakPrediction = forecasts.length > 0 
    ? forecasts.reduce((max, f) => f.predictedLoad > max.predictedLoad ? f : max, forecasts[0])
    : null;

  res.success({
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
});

const createForecastSchema = Joi.object({
  zone_id: Joi.string().required(),
  forecast_hour: Joi.date().iso().required(),
  predicted_load_mw: Joi.number().min(0).required(),
  confidence_percent: Joi.number().min(0).max(100).optional(),
  weather_adjustment_factor: Joi.number().optional()
});

const createForecast = asyncHandler(async (req, res) => {
  const { zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor } = req.body;

  const result = await query(
    `INSERT INTO load_forecasts 
     (zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor, model_version)
     VALUES ($1, $2, $3, $4, $5, 'v2.1')
     RETURNING *`,
    [zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor]
  );

  res.created({ forecast: result.rows[0] });
});

module.exports = { getForecast, createForecast, createForecastSchema };