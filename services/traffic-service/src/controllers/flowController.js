const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getFlow = asyncHandler(async (req, res) => {
  const { intersection_id, minutes = 15 } = req.query;
  const params = [];
  let paramCount = 0;

  let queryStr = `
    SELECT 
      i.name as intersection_name,
      i.id as intersection_id,
      AVG(tf.vehicle_count)::int as avg_vehicle_count,
      AVG(tf.average_speed)::numeric(5,2) as avg_speed,
      MODE() WITHIN GROUP (ORDER BY tf.congestion_level) as congestion_level,
      COUNT(*) as sample_count,
      MAX(tf.timestamp) as last_update
    FROM traffic_flow tf
    JOIN intersections i ON tf.intersection_id = i.id
    WHERE tf.timestamp > NOW() - INTERVAL '1 minute' * $1
  `;
  params.push(parseInt(minutes) || 15);
  paramCount = 1;

  if (intersection_id) {
    queryStr += ` AND tf.intersection_id = $${++paramCount}`;
    params.push(intersection_id);
  }

  queryStr += ' GROUP BY i.id, i.name ORDER BY avg_speed ASC';

  const result = await query(queryStr, params);

  const overallResult = await query(`
    SELECT 
      COUNT(DISTINCT intersection_id) as active_intersections,
      AVG(vehicle_count)::int as avg_vehicles,
      AVG(average_speed)::numeric(5,2) as avg_speed
    FROM traffic_flow
    WHERE timestamp > NOW() - INTERVAL '1 minute' * $1
  `, [parseInt(minutes) || 15]);

  res.success({
    intersections: result.rowCount,
    activeIntersections: parseInt(overallResult.rows[0]?.active_intersections || 0),
    averageSpeed: parseFloat(overallResult.rows[0]?.avg_speed || 0),
    averageVehicleCount: parseInt(overallResult.rows[0]?.avg_vehicles || 0),
    flowData: result.rows,
    timeWindow: `${minutes} minutes`,
    lastUpdate: new Date().toISOString()
  });
});

const routePlanSchema = Joi.object({
  origin: Joi.string().required(),
  destination: Joi.string().required(),
  preferences: Joi.object().optional()
});

const planRoute = asyncHandler(async (req, res) => {
  const { origin, destination, preferences = {} } = req.body;

  const incidentsResult = await query(`
    SELECT type, severity, latitude, longitude
    FROM traffic_incidents
    WHERE status = 'active' AND severity IN ('high', 'critical')
  `);

  const flowResult = await query(`
    SELECT i.name, tf.congestion_level, i.latitude, i.longitude
    FROM traffic_flow tf
    JOIN intersections i ON tf.intersection_id = i.id
    WHERE tf.timestamp > NOW() - INTERVAL '30 minutes'
    ORDER BY tf.timestamp DESC
  `);

  const avoidAreas = incidentsResult.rows.map(inc => ({
    type: inc.type,
    severity: inc.severity,
    location: { lat: inc.latitude, lng: inc.longitude }
  }));

  const congestedAreas = flowResult.rows
    .filter(f => f.congestion_level === 'heavy' || f.congestion_level === 'critical')
    .map(f => ({
      intersection: f.name,
      level: f.congestion_level,
      location: { lat: f.latitude, lng: f.longitude }
    }));

  const baseDistance = Math.floor(Math.random() * 15) + 3;
  const baseTime = Math.floor(baseDistance * 2.5) + 5;
  const delayFactor = congestedAreas.length > 0 ? 1.3 : 1.0;

  res.success({
    origin,
    destination,
    distance: baseDistance,
    estimatedTime: Math.floor(baseTime * delayFactor),
    trafficConditions: congestedAreas.length > 3 ? 'heavy' : congestedAreas.length > 0 ? 'moderate' : 'light',
    avoidAreas: avoidAreas.slice(0, 5),
    congestedIntersections: congestedAreas.slice(0, 5),
    alternativeRoutes: [
      { 
        name: 'Highway Route',
        distance: baseDistance + 2, 
        estimatedTime: Math.floor(baseTime * 0.9), 
        via: 'Highway 7',
        trafficConditions: 'moderate'
      },
      { 
        name: 'Scenic Route',
        distance: baseDistance - 1, 
        estimatedTime: Math.floor(baseTime * 1.2), 
        via: 'River Road',
        trafficConditions: 'light'
      }
    ],
    calculatedAt: new Date().toISOString()
  });
});

module.exports = {
  getFlow,
  planRoute,
  routePlanSchema
};