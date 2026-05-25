const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const helmet = require('helmet');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const { expressjwt: expressJwt } = require('express-jwt');
const httpProxy = require('http-proxy');
const { query } = require('../../shared/db');
const { errorHandler, notFoundHandler, standardLimiter, validate, Joi } = require('../../shared/middleware');
const { createHealthRoutes } = require('../../shared/health');
const { createMetricsRegistry, metricsMiddleware, metricsEndpoint } = require('../../shared/metrics');
const { initErrorTracking } = require('../../shared/errorTracking');
const rateLimit = require('express-rate-limit');
const fs = require('fs');
const path = require('path');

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
app.use(express.json({ limit: '1mb' }));
app.use(standardLimiter);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

// JWT Configuration — RS256 preferred for production
const JWT_SECRET = process.env.JWT_SECRET || 'development-secret-key-change-in-production';
const JWT_ALGORITHM = process.env.JWT_ALGORITHM || 'RS256';
const BCRYPT_ROUNDS = parseInt(process.env.BCRYPT_ROUNDS || '12', 10);

// Load keys based on algorithm
let jwtPrivateKey;
let jwtPublicKey;
if (JWT_ALGORITHM === 'RS256') {
  const privateKeyPath = process.env.JWT_PRIVATE_KEY_PATH || path.join(__dirname, '../../keys/private.pem');
  const publicKeyPath = process.env.JWT_PUBLIC_KEY_PATH || path.join(__dirname, '../../keys/public.pem');
  try {
    jwtPrivateKey = fs.readFileSync(privateKeyPath, 'utf8');
    jwtPublicKey = fs.readFileSync(publicKeyPath, 'utf8');
    console.log('✅ RS256 JWT keys loaded');
  } catch (err) {
    console.warn(`RS256 keys not found, falling back to HS256: ${err.message}`);
    jwtPrivateKey = JWT_SECRET;
    jwtPublicKey = JWT_SECRET;
  }
} else {
  jwtPrivateKey = JWT_SECRET;
  jwtPublicKey = JWT_SECRET;
}

// Validation schemas
const registerSchema = Joi.object({
  email: Joi.string().email({ tlds: { allow: false } }).max(255).required(),
  password: Joi.string().min(8).max(128).required(),
  name: Joi.string().min(1).max(255).required()
});

const loginSchema = Joi.object({
  email: Joi.string().email({ tlds: { allow: false } }).max(255).required(),
  password: Joi.string().required()
});

// JWT Authentication Middleware — use public key for verification
const authenticate = expressJwt({
  secret: jwtPublicKey,
  algorithms: [JWT_ALGORITHM]
}).unless({
  path: [
    '/',
    '/api/status',
    '/api/auth/login',
    '/api/auth/register',
    '/favicon.ico',
    /^\/health/,
    /^\/metrics/,
    /^\/api\/[a-z-]+\/status$/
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
      message: 'Invalid or expired token',
      code: err.code
    });
  }
  next(err);
});

// Auth Endpoints — use strict rate limiter
const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: 'Too many authentication attempts — please try again later' }
});

app.post('/api/auth/register', authLimiter, validate('body', registerSchema), async (req, res) => {
  try {
    const { email, password, name } = req.body;

    // Check if user already exists
    const existingUser = await query('SELECT id FROM users WHERE email = $1', [email]);
    if (existingUser.rows.length > 0) {
      return res.status(409).json({ success: false, error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);

    const result = await query(
      `INSERT INTO users (email, name, password_hash, role, created_at, updated_at) 
       VALUES ($1, $2, $3, 'citizen', NOW(), NOW()) 
       RETURNING id, email, name, role, created_at`,
      [email, name, passwordHash]
    );

    const user = result.rows[0];

    const token = jwt.sign(
      { userId: user.id, email: user.email, role: user.role },
      jwtPrivateKey,
      { expiresIn: '24h', algorithm: JWT_ALGORITHM }
    );

    res.status(201).json({ success: true, data: { token, user: { id: user.id, email, name, role: user.role } } });
  } catch (error) {
    errorTracker.captureException(error, { extra: { endpoint: 'register' } });
    console.error('Registration error:', error);
    res.status(500).json({ success: false, error: 'Registration failed' });
  }
});

app.post('/api/auth/login', authLimiter, validate('body', loginSchema), async (req, res) => {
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
      jwtPrivateKey,
      { expiresIn: '24h', algorithm: JWT_ALGORITHM }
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

// ==============================================
// SERVICE PROXY CONFIGURATION
// All domain API calls are routed through here after JWT validation
// Uses http-proxy (CommonJS compatible) instead of http-proxy-middleware (ESM-only)
// ==============================================
const SERVICE_URLS = {
  traffic:     process.env.TRAFFIC_SERVICE_URL     || 'http://localhost:3001',
  energy:      process.env.ENERGY_SERVICE_URL      || 'http://localhost:3002',
  environment: process.env.ENVIRONMENT_SERVICE_URL || 'http://localhost:3003',
  citizen:     process.env.CITIZEN_SERVICE_URL     || 'http://localhost:3004',
  safety:      process.env.SAFETY_SERVICE_URL      || 'http://localhost:3006',
  water:       process.env.WATER_SERVICE_URL       || 'http://localhost:3007',
  orchestrator: process.env.ORCHESTRATOR_SERVICE_URL || 'http://localhost:3009'
};

function createProxyMiddleware(targetUrl) {
  const proxy = httpProxy.createProxyServer({
    target: targetUrl,
    changeOrigin: true
  });

  proxy.on('error', (err, req, res) => {
    if (!res.headersSent) {
      res.status(502).json({ success: false, error: 'Service unavailable', message: err.message });
    }
  });

  return (req, res) => {
    proxy.web(req, res);
  };
}

app.use('/api/traffic',     createProxyMiddleware(SERVICE_URLS.traffic));
app.use('/api/energy',      createProxyMiddleware(SERVICE_URLS.energy));
app.use('/api/environment', createProxyMiddleware(SERVICE_URLS.environment));
app.use('/api/citizen',     createProxyMiddleware(SERVICE_URLS.citizen));
app.use('/api/safety',      createProxyMiddleware(SERVICE_URLS.safety));

// Water service handles /api/water, /api/waste, /api/lighting, /api/billing, /api/maintenance
const waterProxy = createProxyMiddleware(SERVICE_URLS.water);
app.use('/api/water',       waterProxy);
app.use('/api/waste',       waterProxy);
app.use('/api/lighting',    waterProxy);
app.use('/api/billing',     waterProxy);
app.use('/api/maintenance', waterProxy);

// Orchestrator: exposed under /api/orchestrator, forwarded to /api on the service
const orchestratorProxy = httpProxy.createProxyServer({
  target: SERVICE_URLS.orchestrator,
  changeOrigin: true
});
orchestratorProxy.on('error', (err, req, res) => {
  if (!res.headersSent) {
    res.status(502).json({ success: false, error: 'Service unavailable', message: err.message });
  }
});
app.use('/api/orchestrator', (req, res) => {
  req.url = req.url.replace(/^\/api\/orchestrator/, '/api');
  orchestratorProxy.web(req, res);
});

// ==============================================
// SOCKET.IO REALTIME CONNECTION
// ==============================================
// Socket.IO realtime connection
io.on('connection', (socket) => {
  console.log(`Client connected: ${socket.id}`);

  socket.on('disconnect', () => {
    console.log(`Client disconnected: ${socket.id}`);
  });
});

// Not found handler
app.use(notFoundHandler);

// Error handler
app.use(errorHandler);

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`✅ TPT Smart City Gateway running on port ${PORT}`);
  console.log(`📡 API: http://localhost:${PORT}/api/status`);
  console.log(`🔌 WebSocket: ws://localhost:${PORT}`);
});