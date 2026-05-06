const express = require('express');
const cors = require('cors');
const { query } = require('../../shared/db');
const app = express();

app.use(cors());
app.use(express.json());

app.get('/api/citizen/status', async (req, res) => {
  try {
    const result = await query('SELECT NOW() as db_time');
    res.json({
      status: 'online',
      service: 'Citizen Engagement Portal',
      version: '0.1.0',
      database: 'connected',
      dbTime: result.rows[0].db_time,
      timestamp: new Date().toISOString()
    });
  } catch (err) {
    res.status(500).json({ status: 'error', message: 'Database connection failed' });
  }
});

// Service Request Ticketing System
app.get('/api/citizen/requests', async (req, res) => {
  try {
    const result = await query(`
      SELECT * FROM citizen_service_requests 
      ORDER BY submitted DESC LIMIT 50
    `);
    
    const openCount = await query("SELECT COUNT(*) as open FROM citizen_service_requests WHERE status != 'resolved'");
    
    res.json({
      openRequests: parseInt(openCount.rows[0].open),
      totalRequests: await query('SELECT COUNT(*) as total FROM citizen_service_requests'),
      requests: result.rows,
      lastUpdate: new Date().toISOString()
    });
  } catch (err) {
    console.error('Requests query error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

app.post('/api/citizen/requests', async (req, res) => {
  const { type, location, description, contact } = req.body;
  
  const id = `REQ-${new Date().getFullYear()}-${Date.now().toString().slice(-4)}`;
  
  try {
    await query(`
      INSERT INTO citizen_service_requests (id, type, location, description, contact, status, submitted, tracking_number) 
      VALUES ($1, $2, $3, $4, $5, 'submitted', NOW(), $6)
    `, [id, type, location, description, contact, Math.random().toString(36).substring(2, 10).toUpperCase()]);
    
    res.status(201).json({
      success: true,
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
  } catch (err) {
    console.error('Request creation error:', err);
    res.status(500).json({ error: 'Failed to create request' });
  }
});

// Public Announcement System
app.get('/api/citizen/announcements', async (req, res) => {
  try {
    const result = await query(`
      SELECT * FROM citizen_announcements 
      WHERE status = 'active' AND (expires IS NULL OR expires > NOW())
      ORDER BY priority DESC, created_at DESC
    `);
    
    const activeCount = result.rows.length;
    
    res.json({
      active: activeCount,
      announcements: result.rows,
      updated: new Date().toISOString()
    });
  } catch (err) {
    console.error('Announcements query error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Feedback Platform
app.post('/api/citizen/feedback', async (req, res) => {
  const { category, rating, comments } = req.body;
  
  const id = `FB-${Date.now()}`;
  
  try {
    await query(`
      INSERT INTO citizen_feedback (id, category, rating, comments, submitted) 
      VALUES ($1, $2, $3, $4, NOW())
    `, [id, category, rating, comments]);
    
    res.status(201).json({
      success: true,
      feedbackId: id,
      message: 'Thank you for your feedback'
    });
  } catch (err) {
    console.error('Feedback creation error:', err);
    res.status(500).json({ error: 'Failed to submit feedback' });
  }
});

// Real-time Status Updates
app.get('/api/citizen/status-updates', async (req, res) => {
  try {
    const result = await query(`
      SELECT * FROM citizen_status_updates 
      ORDER BY time DESC LIMIT 10
    `);
    
    res.json({
      updates: result.rows,
      lastUpdate: new Date().toISOString()
    });
  } catch (err) {
    console.error('Status updates query error:', err);
    res.status(500).json({ error: 'Database error' });
  }
});

// Push Notification Subscriptions
app.post('/api/citizen/notifications/subscribe', async (req, res) => {
  const { deviceId, preferences } = req.body;
  
  try {
    await query(`
      INSERT INTO citizen_notification_subscriptions (device_id, preferences, subscribed_at) 
      VALUES ($1, $2::TEXT[], NOW())
      ON CONFLICT (device_id) DO UPDATE SET preferences = $2::TEXT[], subscribed_at = NOW()
    `, [deviceId, preferences]);
    
    res.json({
      success: true,
      subscribed: true,
      message: 'Successfully subscribed to notifications'
    });
  } catch (err) {
    console.error('Subscription error:', err);
    res.status(500).json({ error: 'Failed to subscribe' });
  }
});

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

const PORT = process.env.PORT || 3004;

app.listen(PORT, async () => {
  console.log(`👥 Citizen Portal running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/citizen/status`);
  await seedDemoData();
  console.log('✅ Phase 8 modules loaded with PostgreSQL');
});

