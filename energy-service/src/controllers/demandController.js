const { query } = require('../../../shared/db');
const { asyncHandler, validate, Joi } = require('../../../shared/middleware');

const getDemandEvents = asyncHandler(async (req, res) => {
  const { status } = req.query;
  let queryStr = `
    SELECT dre.*, z.name as zone_name,
      ROUND((dre.actual_reduction_mw / NULLIF(dre.target_reduction_mw, 0) * 100)::numeric, 1) as reduction_percentage
    FROM demand_response_events dre
    JOIN energy_zones z ON dre.zone_id = z.id
    WHERE 1=1
  `;
  const params = [];
  let paramCount = 0;

  if (status) {
    queryStr += ` AND dre.status = $${++paramCount}`;
    params.push(status);
  }

  queryStr += ' ORDER BY dre.start_time DESC';

  const result = await query(queryStr, params);

  const statsResult = await query(`
    SELECT 
      COUNT(*) FILTER (WHERE status = 'active') as active_events,
      COUNT(*) FILTER (WHERE status = 'scheduled') as scheduled_events,
      COALESCE(SUM(participating_meters), 0) as total_participants,
      COALESCE(SUM(actual_reduction_mw), 0) as total_reduction
    FROM demand_response_events
  `);

  const events = result.rows;
  const activeEvents = events.filter(e => e.status === 'active');

  res.success({
    activeEvents: parseInt(statsResult.rows[0].active_events),
    scheduledEvents: parseInt(statsResult.rows[0].scheduled_events),
    currentLevel: activeEvents.length > 2 ? 'high' : activeEvents.length > 0 ? 'moderate' : 'low',
    participatingCustomers: parseInt(statsResult.rows[0].total_participants),
    loadReductionTarget: parseFloat(activeEvents.reduce((sum, e) => sum + parseFloat(e.target_reduction_mw || 0), 0).toFixed(1)),
    currentReduction: parseFloat(statsResult.rows[0].total_reduction),
    events: events,
    lastUpdate: new Date().toISOString()
  });
});

const getDemandEventById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const result = await query(`
    SELECT dre.*, z.name as zone_name
    FROM demand_response_events dre
    JOIN energy_zones z ON dre.zone_id = z.id
    WHERE dre.id = $1
  `, [id]);

  if (result.rowCount === 0) return res.error('Demand response event not found', 404);

  const participantsResult = await query(`
    SELECT drp.*, sm.meter_type, sm.location
    FROM demand_response_participants drp
    JOIN smart_meters sm ON drp.meter_id = sm.id
    WHERE drp.event_id = $1
  `, [id]);

  res.success({
    ...result.rows[0],
    participants: participantsResult.rows
  });
});

const createDemandSchema = Joi.object({
  id: Joi.string().required(),
  event_type: Joi.string().valid('peak_shaving', 'frequency_regulation', 'emergency_curtailment', 'economic').required(),
  zone_id: Joi.string().required(),
  start_time: Joi.date().iso().required(),
  end_time: Joi.date().iso().optional(),
  target_reduction_mw: Joi.number().min(0).optional(),
  incentive_rate: Joi.number().min(0).optional(),
  description: Joi.string().max(1000).optional()
});

const createDemandEvent = asyncHandler(async (req, res) => {
  const { id, event_type, zone_id, start_time, end_time, target_reduction_mw, incentive_rate, description } = req.body;

  const result = await query(
    `INSERT INTO demand_response_events 
     (id, event_type, zone_id, status, start_time, end_time, target_reduction_mw, incentive_rate, description)
     VALUES ($1, $2, $3, 'scheduled', $4, $5, $6, $7, $8)
     RETURNING *`,
    [id, event_type, zone_id, start_time, end_time, target_reduction_mw, incentive_rate, description]
  );

  res.created({ event: result.rows[0] });
});

const updateDemandSchema = Joi.object({
  status: Joi.string().valid('scheduled', 'active', 'completed', 'cancelled').optional(),
  actual_reduction_mw: Joi.number().min(0).optional(),
  participating_meters: Joi.number().integer().min(0).optional()
});

const updateDemandEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status, actual_reduction_mw, participating_meters } = req.body;

  const result = await query(
    `UPDATE demand_response_events 
     SET status = COALESCE($1, status),
         actual_reduction_mw = COALESCE($2, actual_reduction_mw),
         participating_meters = COALESCE($3, participating_meters),
         updated_at = NOW()
     WHERE id = $4
     RETURNING *`,
    [status, actual_reduction_mw, participating_meters, id]
  );

  if (result.rowCount === 0) return res.error('Event not found', 404);
  res.success({ event: result.rows[0] });
});

module.exports = {
  getDemandEvents,
  getDemandEventById,
  createDemandEvent,
  createDemandSchema,
  updateDemandEvent,
  updateDemandSchema
};