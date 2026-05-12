const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getAlerts = asyncHandler(async (req, res) => {
  const { status, severity, type } = req.query;
  let queryStr = `
    SELECT ea.*, z.name as zone_name
    FROM energy_alerts ea
    LEFT JOIN energy_zones z ON ea.zone_id = z.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (status) {
    queryStr += ` AND ea.status = $${++paramCount}`;
    params.push(status);
  }
  if (severity) {
    queryStr += ` AND ea.severity = $${++paramCount}`;
    params.push(severity);
  }
  if (type) {
    queryStr += ` AND ea.alert_type = $${++paramCount}`;
    params.push(type);
  }

  queryStr += ' ORDER BY ea.created_at DESC';

  const result = await query(queryStr, params);

  const statsResult = await query(`
    SELECT 
      COUNT(*) FILTER (WHERE status = 'active') as active,
      COUNT(*) FILTER (WHERE severity = 'critical') as critical,
      COUNT(*) FILTER (WHERE severity = 'high') as high
    FROM energy_alerts
  `);

  res.success({
    count: result.rowCount,
    stats: statsResult.rows[0],
    alerts: result.rows,
    lastUpdate: new Date().toISOString()
  });
});

const updateAlertSchema = Joi.object({
  status: Joi.string().valid('active', 'acknowledged', 'resolved').optional(),
  acknowledged_by: Joi.string().max(100).optional()
});

const updateAlert = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, acknowledged_by } = req.body;

  const result = await query(
    `UPDATE energy_alerts 
     SET status = COALESCE($1, status),
         acknowledged_by = COALESCE($2, acknowledged_by),
         resolved_at = CASE WHEN $1 = 'resolved' THEN NOW() ELSE resolved_at END
     WHERE id = $3
     RETURNING *`,
    [status, acknowledged_by, id]
  );

  if (result.rowCount === 0) return res.error('Alert not found', 404);
  res.success({ alert: result.rows[0] });
});

module.exports = { getAlerts, updateAlert, updateAlertSchema };