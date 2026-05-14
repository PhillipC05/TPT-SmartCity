const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { expressjwt: expressJwt } = require('express-jwt');
const { query } = require('../shared/db');
const { standardLimiter, strictLimiter } = require('../shared/middleware');
const { createHealthRoutes } = require('../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../shared/metrics');
const { initErrorTracking } = require('../shared/errorTracking');
const rateLimit = require('express-rate-limit');

const app = express();
const server = http.createServer(app);

// Prometheus Metrics
const metrics = createMetricsRegistry('api_gateway');
app.use(metricsMiddleware(metrics));
app.get('/metrics', metricsEndpoint(metrics));

// Sentry Error Tracking
const errorTracker = initErrorTracking({
  serviceName: 'api-gateway',
  version: '0.1.0'
});

// Health Check Endpoints
const health = createHealthRoutes({
  serviceName: 'TPT Smart City Gateway',
  version: '0.1.0',
  hasDatabase: true
});
health.registerHealthRoutes(app);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https:"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https:"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'", "ws:", "wss:", "http:", "https:"],
      fontSrc: ["'self'", "https:"],
      objectSrc: ["'none'"],
      mediaSrc: ["'self'"],
      frameSrc: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(cors());
app.use(express.json());
app.use(standardLimiter);

const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

// JWT Configuration
const JWT_SECRET = process.env.JWT_SECRET || 'development-secret-key-change-in-production';

// JWT Authentication Middleware
const authenticate = expressJwt({
  secret: JWT_SECRET,
  algorithms: ['HS256']
}).unless({ 
  path: [
    '/',
    '/api/status', 
    '/api/auth/login', 
    '/api/auth/register',
    '/favicon.ico'
  ] 
});

app.use(authenticate);

// JWT Error Handler
app.use((err, req, res, next) => {
  if (err.name === 'UnauthorizedError') {
    errorTracker.captureException(err, { level: 'warning', tags: { type: 'auth' } });
    return res.status(401).json({ 
      success: false,
      error: 'Unauthorized',
      message: err.message,
      code: err.code
    });
  }
  next(err);
});

// Auth Endpoints — use strict rate limiter
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts — please try again later' }
});

app.post('/api/auth/register', authLimiter, async (req, res) => {
  try {
    const { email, password, name } = req.body;

    // Check if user already exists
    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(400).json({ success: false, error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const id = `user-${Date.now()}`;

    const result = await query(
      `INSERT INTO users (id, email, name, password_hash, role, created_at, updated_at) 
       VALUES ($1, $2, $3, $4, 'citizen', NOW(), NOW()) 
       RETURNING id, email, name, role, created_at`,
      [id, email, name, passwordHash]
    );

    const user = result.rows[0];

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ success: true, data: { token, user: { id: user.id, email, name, role: user.role } } });
  } catch (error) {
    errorTracker.captureException(error, { extra: { endpoint: 'register' } });
    console.error('Registration error:', error);
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
});

app.post('/api/auth/login', authLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    const result = await query(
      'SELECT id, email, name, password_hash, role FROM users WHERE email = $1',
      [email]
    );

    const user = result.rows[0];

    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      return res.status(401).json({ success: false, error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({ success: true, data: { token, user: { id: user.id, email, name: user.name, role: user.role } } });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ success: false, error: 'Login failed' });
  }
});

// Role Authorization Middleware
function requireRole(roles) {
  return (req, res, next) => {
    if (!req.auth || !roles.includes(req.auth.role)) {
      return res.status(403).json({ success: false, error: 'Insufficient permissions' });
    }
    next();
  };
}

// Root endpoint
app.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      message: 'TPT Smart City Gateway API',
      status: 'online',
      version: '0.1.0',
      docs: 'Visit http://localhost:8080 for frontend interface'
    }
  });
});

// Status endpoint
app.get('/api/status', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'online',
      service: 'TPT Smart City Gateway',
      version: '0.1.0',
      timestamp: new Date().toISOString(),
      authenticated: req.auth ? true : false,
      user: req.auth ? req.auth.email : null
    }
  });
});

// Protected admin endpoint example
app.get('/api/admin/dashboard', requireRole(['admin', 'operator']), (req, res) => {
  res.json({
    success: true,
    data: {
      message: 'Admin dashboard access granted',
      user: req.auth
    }
  });
});

// Socket.IO realtime connection
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`✅ TPT Smart City Gateway running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/status`);
  console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
});