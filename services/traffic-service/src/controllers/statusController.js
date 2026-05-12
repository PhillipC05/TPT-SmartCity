const { query } = require('../../../shared/db');
const { asyncHandler } = require('../../../shared/middleware');

const getStatus = asyncHandler(async (req, res) => {
  const dbResult = await query('SELECT NOW() as db_time');
  res.success({
    status: 'online',
    service: 'Traffic Management Service',
    version: '1.0.0',
    database: 'connected',
    dbTime: dbResult.rows[0].db_time,
    timestamp: new Date().toISOString()
  });
});

module.exports = { getStatus };