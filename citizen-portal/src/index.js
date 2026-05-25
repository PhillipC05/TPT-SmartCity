const express = require('express');
const cors = require('cors');
const { query } = require('../../shared/db');
const { asyncHandler, errorHandler, notFoundHandler, responseMiddleware, standardLimiter, validate, Joi } = require('../../shared/middleware');
const { createAuthMiddleware, authErrorHandler } = require('../../shared/middleware/auth');
const { createHealthRoutes } = require('../../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../../shared/metrics');
const { initErrorTracking } = require('../../shared/errorTracking');

const app = express();

app.use(cors());
app.use(express.json());
app.use(responseMiddleware);
app.use(standardLimiter);

// JWT Authentication (health/metrics/status endpoints are public)
app.use(createAuthMiddleware());

// Prometheus Metrics
const metrics = createMetricsRegistry('citizen_portal');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'citizen-portal',
  version: '0.1.0'
});

// Health Check Endpoints (liveness, readiness, full health)
const health = createHealthRoutes({
  serviceName: 'Citizen Engagement Portal',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

app.get('/api/citizen/status', asyncHandler(async (req, res) => {
  const result = await query('SELECT NOW() as db_time');
  res.success({
    status: 'online',
    service: 'Citizen Engagement Portal',
    version: '0.1.0',
    database: 'connected',
    dbTime: result.rows[0].db_time,
    timestamp: new Date().toISOString()
  });
}));

// Service Request Ticketing System
app.get('/api/citizen/requests', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM citizen_service_requests 
    ORDER BY submitted DESC LIMIT 50
  `);

  const openCount = await query("SELECT COUNT(*) as open FROM citizen_service_requests WHERE status != 'resolved'");

  res.success({
    openRequests: parseInt(openCount.rows[0].open),
    totalRequests: await query('SELECT COUNT(*) as total FROM citizen_service_requests'),
    requests: result.rows,
    lastUpdate: new Date().toISOString()
  });
}));

const createRequestSchema = Joi.object({
  type: Joi.string().max(100).required(),
  location: Joi.string().max(500).required(),
  description: Joi.string().max(2000).optional().allow(null, ''),
  contact: Joi.string().max(200).optional().allow(null, '')
});

app.post('/api/citizen/requests', validate('body', createRequestSchema), asyncHandler(async (req, res) => {
  const { type, location, description, contact } = req.body;

  const id = `REQ-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;

  await query(`
    INSERT INTO citizen_service_requests (id, type, location, description, contact, status, submitted, tracking_number) 
    VALUES ($1, $2, $3, $4, $5, 'submitted', NOW(), $6)
  `, [id, type, location, description, contact, Math.random().toString(36).substring(2, 10).toUpperCase()]);

  res.created({
    ticket: {
      id,
      type,
      location,
      description,
      contact,
      status: 'submitted',
      submitted: new Date().toISOString(),
      trackingNumber: Math.random().toString(36).substring(2, 10).toUpperCase()
    },
    message: 'Service request submitted successfully'
  });
}));

// Public Announcement System
app.get('/api/citizen/announcements', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM citizen_announcements 
    WHERE status = 'active' AND (expires IS NULL OR expires > NOW())
    ORDER BY priority DESC, created_at DESC
  `);

  const activeCount = result.rows.length;

  res.success({
    active: activeCount,
    announcements: result.rows,
    updated: new Date().toISOString()
  });
}));

const feedbackSchema = Joi.object({
  category: Joi.string().max(100).required(),
  rating: Joi.number().integer().min(1).max(5).required(),
  comments: Joi.string().max(2000).optional().allow(null, '')
});

// Recent Feedback endpoint
app.get('/api/citizen/feedback/recent', asyncHandler(async (req, res) => {
  const { limit = 5 } = req.query;
  const result = await query(`
    SELECT id, category, rating, comments, submitted
    FROM citizen_feedback
    ORDER BY submitted DESC
    LIMIT $1
  `, [parseInt(limit)]);

  const totalResult = await query('SELECT COUNT(*) as total FROM citizen_feedback');

  res.success({
    total: parseInt(totalResult.rows[0].total),
    feedback: result.rows,
    lastUpdate: new Date().toISOString()
  });
}));

// Feedback Platform
app.post('/api/citizen/feedback', validate('body', feedbackSchema), asyncHandler(async (req, res) => {
  const { category, rating, comments } = req.body;

  const id = `FB-${Date.now()}`;

  await query(`
    INSERT INTO citizen_feedback (id, category, rating, comments, submitted) 
    VALUES ($1, $2, $3, $4, NOW())
  `, [id, category, rating, comments]);

  res.created({
    feedbackId: id,
    message: 'Thank you for your feedback'
  });
}));

// Real-time Status Updates
app.get('/api/citizen/status-updates', asyncHandler(async (req, res) => {
  const result = await query(`
    SELECT * FROM citizen_status_updates 
    ORDER BY time DESC LIMIT 10
  `);

  res.success({
    updates: result.rows,
    lastUpdate: new Date().toISOString()
  });
}));

const subscriptionSchema = Joi.object({
  deviceId: Joi.string().required(),
  preferences: Joi.array().items(Joi.string()).optional()
});

// Push Notification Subscriptions
app.post('/api/citizen/notifications/subscribe', validate('body', subscriptionSchema), asyncHandler(async (req, res) => {
  const { deviceId, preferences } = req.body;

  await query(`
    INSERT INTO citizen_notification_subscriptions (device_id, preferences, subscribed_at) 
    VALUES ($1, $2::TEXT[], NOW())
    ON CONFLICT (device_id) DO UPDATE SET preferences = $2::TEXT[], subscribed_at = NOW()
  `, [deviceId, preferences]);

  res.success({
    subscribed: true,
    message: 'Successfully subscribed to notifications'
  });
}));

const notificationDispatchSchema = Joi.object({
  title: Joi.string().max(200).required(),
  body: Joi.string().max(2000).required(),
  category: Joi.string().valid('emergency','maintenance','announcements','traffic','environment','energy').optional().default('announcements'),
  targetDevice: Joi.string().optional(),
  targetPreference: Joi.string().optional()
});

// Push Notification Dispatch Endpoint
app.post('/api/citizen/notifications/send', validate('body', notificationDispatchSchema), asyncHandler(async (req, res) => {
  const { title, body, category, targetDevice, targetPreference } = req.body;

  let targets;

  if (targetDevice) {
    // Send to specific device
    const result = await query(
      'SELECT device_id, preferences FROM citizen_notification_subscriptions WHERE device_id = $1',
      [targetDevice]
    );
    targets = result.rows;
    if (targets.length === 0) {
      return res.error('Device not found or not subscribed', 404);
    }
  } else if (targetPreference) {
    // Send to all subscribers with a given preference
    const result = await query(
      'SELECT device_id, preferences FROM citizen_notification_subscriptions WHERE $1 = ANY(preferences)',
      [targetPreference]
    );
    targets = result.rows;
  } else {
    // Broadcast to all subscribers
    const result = await query('SELECT device_id, preferences FROM citizen_notification_subscriptions');
    targets = result.rows;
  }

  const dispatched = targets.length;
  const notificationId = `N-${Date.now()}`;

  // Log the notification dispatch
  console.log(`[NOTIFICATION] ${notificationId}: "${title}" dispatched to ${dispatched} devices (category: ${category})`);

  res.success({
    notificationId,
    title,
    body,
    category,
    dispatched,
    targets: targets.map(t => t.device_id),
    timestamp: new Date().toISOString(),
    message: `Notification dispatched to ${dispatched} device(s)`
  });
}));

// Get notification subscriptions (for admin/monitoring)
app.get('/api/citizen/notifications/subscriptions', asyncHandler(async (req, res) => {
  const result = await query('SELECT device_id, preferences, subscribed_at FROM citizen_notification_subscriptions ORDER BY subscribed_at DESC');
  res.success({
    total: result.rows.length,
    subscriptions: result.rows,
    timestamp: new Date().toISOString()
  });
}));

async function seedDemoData() {
  try {
    // Seed service requests
    const reqCount = await query('SELECT COUNT(*) FROM citizen_service_requests');
    if (parseInt(reqCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO citizen_service_requests (id, type, location, description, contact, status, submitted) VALUES
        ('REQ-2026-0012', 'street_light', 'Main & 3rd', 'Street light not working', 'john.doe@email.com', 'in_progress', NOW() - INTERVAL '1 hour'),
        ('REQ-2026-0015', 'pothole', 'Oak Street', 'Large pothole causing traffic issues', 'jane.smith@email.com', 'assigned', NOW() - INTERVAL '2 hours'),
        ('REQ-2026-0017', 'waste_collection', 'Park Avenue', 'Missed waste pickup', 'bob.wilson@email.com', 'resolved', NOW() - INTERVAL '1 day')
      `);
      console.log('✅ Seeded citizen_service_requests');
    }

    // Seed announcements
    const annCount = await query('SELECT COUNT(*) FROM citizen_announcements');
    if (parseInt(annCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO citizen_announcements (id, title, message, priority, status, expires) VALUES
        ('ANN-087', 'Water Maintenance Schedule', 'Scheduled water main maintenance on Oak St tomorrow 8AM-12PM', 'medium', 'active', NOW() + INTERVAL '2 days'),
        ('ANN-088', 'Road Closure - Bridge Street', 'Bridge Street closed for repairs starting Monday', 'high', 'active', NOW() + INTERVAL '1 day'),
        ('ANN-089', 'Recycling Collection Change', 'New recycling pickup schedule effective next week', 'low', 'active', NOW() + INTERVAL '5 days')
      `);
      console.log('✅ Seeded citizen_announcements');
    }

    // Seed feedback
    const fbCount = await query('SELECT COUNT(*) FROM citizen_feedback');
    if (parseInt(fbCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO citizen_feedback (id, category, rating, comments) VALUES
        ('FB-12345', 'general', 4, 'Great service improvement'),
        ('FB-12346', 'complaint', 2, 'Waste collection delay')
      `);
      console.log('✅ Seeded citizen_feedback');
    }

    // Seed status updates
    const updCount = await query('SELECT COUNT(*) FROM citizen_status_updates');
    if (parseInt(updCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO citizen_status_updates (service, message, "time") VALUES
        ('waste', 'North zone collection completed ahead of schedule', NOW() - INTERVAL '30 minutes'),
        ('traffic', 'Traffic incident cleared on Highway 7', NOW() - INTERVAL '15 minutes'),
        ('energy', 'Peak demand advisory lifted', NOW() - INTERVAL '5 minutes')
      `);
      console.log('✅ Seeded citizen_status_updates');
    }

    // Seed notification subscriptions
    const subCount = await query('SELECT COUNT(*) FROM citizen_notification_subscriptions');
    if (parseInt(subCount.rows[0].count) === 0) {
      await query(`
        INSERT INTO citizen_notification_subscriptions (device_id, preferences) VALUES
        ('device-abc123', ARRAY['emergency','maintenance']),
        ('device-def456', ARRAY['announcements'])
      `);
      console.log('✅ Seeded citizen_notification_subscriptions');
    }

  } catch (err) {
    console.error('Citizen portal seed error:', err);
  }
}

// ============================================
// NOT FOUND & ERROR HANDLER
// ============================================

app.use(errorTracker.sentryErrorHandler);
app.use(authErrorHandler);
app.use(notFoundHandler);
app.use(errorHandler);

const PORT = process.env.PORT || 3004;

app.listen(PORT, async () => {
  console.log(`👥 Citizen Portal running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/citizen/status`);
  await seedDemoData();
  console.log('✅ Phase 8 modules loaded with PostgreSQL');
});