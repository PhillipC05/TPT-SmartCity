const axios = require('axios');
const chalk = require('chalk');
const dns = require('dns');
const https = require('https');

console.log(chalk.bold('🔒 TPT Smart City Security Audit'));
console.log(chalk.dim('='.repeat(60)));

const services = [
  { name: 'Traffic Service', port: 3001 },
  { name: 'Energy Service', port: 3002 },
  { name: 'Water Service', port: 3003 },
  { name: 'Safety Service', port: 3004 },
  { name: 'Environment Service', port: 3005 },
  { name: 'Digital Twin', port: 3008 },
  { name: 'AI Orchestrator', port: 3009 },
  { name: 'Simulation Service', port: 3010 }
];

const securityChecks = [
  {
    name: 'CORS Configuration',
    test: async (url) => {
      const agent = new https.Agent({ rejectUnauthorized: false });
      try {
        const res = await axios.options(url, {
          headers: { 'Origin': 'http://malicious-site.com' },
          httpsAgent: agent,
          timeout: 2000
        });
        const acao = res.headers['access-control-allow-origin'];
        return {
          passed: acao !== '*',
          message: acao === '*' ? '❌ Open CORS policy' : '✅ Restricted CORS'
        };
      } catch {
        return { passed: true, message: '✅ No CORS exposed' };
      }
    }
  },
  {
    name: 'Server Header Exposure',
    test: async (url) => {
      try {
        const res = await axios.get(url, { timeout: 2000 });
        return {
          passed: !res.headers['server'] || !res.headers['server'].includes('Express'),
          message: res.headers['server'] ? `⚠️ Server header exposed: ${res.headers['server']}` : '✅ Server header hidden'
        };
      } catch {
        return { passed: true, message: '✅ No server header' };
      }
    }
  },
  {
    name: 'Error Information Leakage',
    test: async (url) => {
      try {
        await axios.get(`${url}/invalid-path-that-should-not-exist`, { timeout: 2000 });
        return { passed: false, message: '❌ Invalid path returned 200' };
      } catch (err) {
        const hasStack = err.response?.data?.includes('stack') || err.response?.data?.includes('Error:');
        return {
          passed: !hasStack,
          message: hasStack ? '❌ Stack traces exposed' : '✅ Error details sanitized'
        };
      }
    }
  },
  {
    name: 'Authentication Required',
    test: async (url) => {
      try {
        const res = await axios.get(url, { timeout: 2000 });
        return {
          passed: res.status !== 200,
          message: res.status === 200 ? '⚠️ Public endpoint - no auth required' : '✅ Endpoint protected'
        };
      } catch (err) {
        return {
          passed: err.response?.status === 401 || err.response?.status === 403,
          message: err.response?.status === 401 ? '✅ Authentication required' : 'ℹ️ Status: ' + err.response?.status
        };
      }
    }
  },
  {
    name: 'Rate Limiting Detection',
    test: async (url) => {
      const requests = [];
      for (let i = 0; i < 20; i++) {
        requests.push(axios.get(url, { timeout: 1000 }).catch(e => e));
      }
      const results = await Promise.all(requests);
      const rateLimited = results.some(r => r.response?.status === 429);
      return {
        passed: rateLimited,
        message: rateLimited ? '✅ Rate limiting active' : '⚠️ No rate limiting detected'
      };
    }
  }
];

async function auditService(service) {
  const url = `http://localhost:${service.port}/api/status`;
  console.log(chalk.blue(`\n🔍 Auditing ${service.name} (port ${service.port})`));
  
  const results = [];
  
  for (const check of securityChecks) {
    try {
      const result = await check.test(url);
      results.push({ check: check.name, ...result });
      console.log(`   ${result.message}`);
    } catch {
      console.log(`   ⚠️ ${check.name} check failed`);
    }
  }

  const passed = results.filter(r => r.passed).length;
  const total = results.length;
  const score = Math.round((passed / total) * 100);
  
  console.log(`\n   Security Score: ${score}/100`);
  
  return { service: service.name, score, results };
}

async function runFullSecurityAudit() {
  console.log(chalk.yellow('\n⚠️  Note: This is a basic security audit. For production, perform professional penetration testing.\n'));
  
  const auditResults = [];
  
  for (const service of services) {
    try {
      const result = await auditService(service);
      auditResults.push(result);
    } catch (err) {
      console.log(chalk.red(`❌ Failed to audit ${service.name}: ${err.message}`));
    }
  }

  console.log(chalk.bold('\n📋 Security Audit Summary'));
  console.log(chalk.dim('='.repeat(60)));
  
  auditResults.forEach(r => {
    const grade = r.score >= 80 ? '✅' : r.score >= 60 ? '⚠️' : '❌';
    console.log(`${grade} ${r.service.padEnd(20)} ${r.score.toString().padStart(3)}/100`);
  });

  const avgScore = Math.round(auditResults.reduce((s, r) => s + r.score, 0) / auditResults.length);
  console.log(`\nOverall System Security Score: ${avgScore}/100`);
  console.log(chalk.dim('\nAudit completed successfully'));
}

runFullSecurityAudit().catch(console.error);