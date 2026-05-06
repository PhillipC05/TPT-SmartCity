/**
 * Production Configuration System
 * Standardized environment variable loading, validation and defaults
 * Used across all microservices
 */

const requiredVariables = [
  'NODE_ENV',
  'PORT',
  'LOG_LEVEL'
];

const defaultConfig = {
  // Server Configuration
  PORT: 3000,
  HOST: '0.0.0.0',
  NODE_ENV: 'production',

  // Logging Configuration
  LOG_LEVEL: 'info',
  LOG_FORMAT: 'json',
  ENABLE_METRICS: true,
  METRICS_PORT: 9090,

  // Health Check Configuration
  HEALTH_CHECK_INTERVAL: 30000,
  SHUTDOWN_TIMEOUT: 10000,

  // Security Configuration
  CORS_ENABLED: true,
  CORS_ORIGIN: '*',
  RATE_LIMIT_ENABLED: true,
  RATE_LIMIT_WINDOW: 900000,
  RATE_LIMIT_MAX_REQUESTS: 100,

  // Service Timeouts
  REQUEST_TIMEOUT: 30000,
  CONNECTION_TIMEOUT: 5000,

  // Database Configuration
  DB_POOL_MIN: 2,
  DB_POOL_MAX: 10,
  DB_CONNECTION_TIMEOUT: 10000,

  // Cache Configuration
  CACHE_TTL: 300,
  CACHE_MAX_KEYS: 10000
};

function loadConfig() {
  const config = { ...defaultConfig };

  // Load environment variables
  Object.keys(process.env).forEach(key => {
    if (defaultConfig.hasOwnProperty(key)) {
      const value = process.env[key];
      const defaultValue = defaultConfig[key];

      // Type conversion
      if (typeof defaultValue === 'number') {
        config[key] = parseInt(value, 10);
      } else if (typeof defaultValue === 'boolean') {
        config[key] = value.toLowerCase() === 'true';
      } else {
        config[key] = value;
      }
    }
  });

  // Validate required variables
  const missing = requiredVariables.filter(key => !process.env[key]);
  if (missing.length > 0) {
    throw new Error(`Missing required environment variables: ${missing.join(', ')}`);
  }

  return Object.freeze(config);
}

module.exports = loadConfig();