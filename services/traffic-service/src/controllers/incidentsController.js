const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getIncidents = asyncHandler(async (req, res) => {
  const { status, severity, type } = req.query;

  let queryStr = `
    SELECT ti.*, i.name as intersection_name
    FROM traffic_incidents ti
    LEFT JOIN intersections i ON ti.intersection_id = i.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (status) {
    queryStr += ` AND ti.status = $${++paramCount}`;
    params.push(status);
  }
  if (severity) {
    queryStr += ` AND ti.severity = $${++paramCount}`;
    params.push(severity);
  }
  if (type) {
    queryStr += ` AND ti.type = $${++paramCount}`;
    params.push(type);
  }

  queryStr += ' ORDER BY ti.reported_at DESC';

  const result = await query(queryStr, params);
  res.success({ count: result.rowCount, incidents: result.rows, lastUpdate: new Date().toISOString() });
});

const getIncidentById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(
    `SELECT ti.*, i.name as intersection_name
     FROM traffic_incidents ti
     LEFT JOIN intersections i ON ti.intersection_id = i.id
     WHERE ti.id = $1`,
    [id]
  );
  if (result.rowCount === 0) return res.error('Incident not found', 404);
  res.success(result.rows[0]);
});

const createIncidentSchema = Joi.object({
  id: Joi.string().optional(),
  type: Joi.string().max(50).required(),
  intersection_id: Joi.string().optional().allow(null, ''),
  latitude: Joi.number().min(-90).max(90).optional(),
  longitude: Joi.number().min(-180).max(180).optional(),
  description: Joi.string().max(1000).optional().allow(null, ''),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  reporter: Joi.string().max(100).optional()
});

const createIncident = asyncHandler(async (req, res) => {
  const { id, type, intersection_id, latitude, longitude, description, severity, reporter } = req.body;

  const result = await query(
    `INSERT INTO traffic_incidents 
     (id, type, intersection_id, latitude, longitude, description, severity, status, reporter)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'active', $8)
     RETURNING *`,
    [id || `inc-${Date.now()}`, type, intersection_id, latitude, longitude, description, severity || 'medium', reporter || 'system']
  );

  res.created({
    incident: result.rows[0],
    message: 'Incident reported successfully'
  });
});

const updateIncidentSchema = Joi.object({
  status: Joi.string().valid('active', 'resolved', 'dismissed').optional(),
  severity: Joi.string().valid('low', 'medium', 'high', 'critical').optional(),
  description: Joi.string().max(1000).optional()
});

const updateIncident = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, severity, description } = req.body;

  const result = await query(
    `UPDATE traffic_incidents 
     SET status = COALESCE($1, status),
         severity = COALESCE($2, severity),
         description = COALESCE($3, description),
         resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
     WHERE id = $4
     RETURNING *`,
    [status, severity, description, id]
  );

  if (result.rowCount === 0) return res.error('Incident not found', 404);
  res.success({ incident: result.rows[0] });
});

module.exports = {
  getIncidents,
  getIncidentById,
  createIncident,
  createIncidentSchema,
  updateIncident,
  updateIncidentSchema
};