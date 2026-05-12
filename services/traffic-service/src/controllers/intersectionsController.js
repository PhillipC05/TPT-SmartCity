const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getIntersections = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT i.*, 
      COUNT(DISTINCT tl.id) as light_count,
      COUNT(DISTINCT ts.id) as sensor_count
    FROM intersections i
    LEFT JOIN traffic_lights tl ON i.id = tl.intersection_id
    LEFT JOIN traffic_sensors ts ON i.id = ts.intersection_id
    GROUP BY i.id
    ORDER BY i.name
  `);
  res.success({ count: result.rowCount, intersections: result.rows });
});

const getIntersectionById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT i.*, 
      json_agg(DISTINCT jsonb_build_object(
        'id', tl.id, 'direction', tl.direction, 'state', tl.current_state, 
        'timer', tl.timer_seconds, 'override', tl.is_override
      )) as lights,
      json_agg(DISTINCT jsonb_build_object(
        'id', ts.id, 'type', ts.type, 'lane', ts.lane, 'status', ts.status
      )) as sensors
    FROM intersections i
    LEFT JOIN traffic_lights tl ON i.id = tl.intersection_id
    LEFT JOIN traffic_sensors ts ON i.id = ts.intersection_id
    WHERE i.id = $1
    GROUP BY i.id`,
    [id]
  );
  if (result.rowCount === 0) return res.error('Intersection not found', 404);
  res.success(result.rows[0]);
});

const batchLightSchema = Joi.object({
  pattern: Joi.string().valid('all_red', 'emergency', 'pedestrian').required(),
  duration: Joi.number().integer().min(1).max(600).optional()
});

const batchUpdateLights = validate('body', batchLightSchema, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { pattern, duration } = req.body;

  let updates = [];
  switch(pattern) {
    case 'all_red':
      updates = [['red', 60]];
      break;
    case 'emergency':
      updates = [['flashing', 300]];
      break;
    case 'pedestrian':
      updates = [['red', 30], ['red', 30], ['green', 30], ['green', 30]];
      break;
  }

  const lightsResult = await query(
    'SELECT id, direction FROM traffic_lights WHERE intersection_id = $1 ORDER BY direction',
    [id]
  );

  for (let i = 0; i < lightsResult.rows.length; i++) {
    const update = updates[i % updates.length];
    await query(
      `UPDATE traffic_lights SET current_state = $1, timer_seconds = $2, last_changed = NOW() WHERE id = $3`,
      [update[0], update[1], lightsResult.rows[i].id]
    );
  }

  res.success({ message: `Intersection ${id} set to ${pattern} pattern` });
}));

module.exports = { getIntersections, getIntersectionById, batchUpdateLights };