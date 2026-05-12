const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getLights = asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT tl.*, i.name as intersection_name, i.latitude, i.longitude
    FROM traffic_lights tl
    JOIN intersections i ON tl.intersection_id = i.id
    ORDER BY i.name, tl.direction
  `);
  res.success({ count: result.rowCount, lights: result.rows, lastUpdate: new Date().toISOString() });
});

const getLightById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
    SELECT tl.*, i.name as intersection_name
    FROM traffic_lights tl
    JOIN intersections i ON tl.intersection_id = i.id
    WHERE tl.id = $1
  `, [id]);
  if (result.rowCount === 0) return res.error('Traffic light not found', 404);
  res.success(result.rows[0]);
});

const updateLightSchema = Joi.object({
  status: Joi.string().valid('green', 'yellow', 'red', 'flashing').required(),
  timer: Joi.number().integer().min(1).max(300).optional(),
  override: Joi.boolean().optional(),
  override_reason: Joi.string().max(255).optional(),
  override_by: Joi.string().max(100).optional()
});

const updateLight = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, timer, override, override_reason, override_by } = req.body;

  const result = await query(`
    UPDATE traffic_lights 
    SET current_state = $1,
        timer_seconds = COALESCE($2, timer_seconds),
        is_override = COALESCE($3, is_override),
        override_state = CASE WHEN $3 THEN $1 ELSE NULL END,
        override_by = CASE WHEN $3 THEN $5 ELSE NULL END,
        override_reason = CASE WHEN $3 THEN $4 ELSE NULL END,
        last_changed = NOW()
    WHERE id = $6
    RETURNING *
  `, [status, timer, override || false, override_reason, override_by, id]);

  if (result.rowCount === 0) return res.error('Traffic light not found', 404);

  await query(
    `INSERT INTO traffic_light_history (light_id, state, duration_seconds) VALUES ($1, $2, $3)`,
    [id, status, timer || 30]
  );

  res.success({
    light: result.rows[0],
    message: `Traffic light ${id} updated to ${status}`,
    timestamp: new Date().toISOString()
  });
});

module.exports = {
  getLights,
  getLightById,
  updateLight,
  updateLightSchema
};