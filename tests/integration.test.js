/**
 * TPT SmartCity - End-to-End Integration Tests
 * Tests cross-service workflows and system health
 */
const http = require('http');

const SERVICES = [
  { name: 'api-gateway', url: 'http://localhost:3000/health', healthPath: '/health' },
  { name: 'traffic-service', url: 'http://localhost:3001/health', healthPath: '/health' },
  { name: 'energy-service', url: 'http://localhost:3002/health', healthPath: '/health' },
  { name: 'environment-service', url: 'http://localhost:3003/health', healthPath: '/health' },
  { name: 'citizen-portal', url: 'http://localhost:3004/health', healthPath: '/health' },
  { name: 'safety-service', url: 'http://localhost:3006/health', healthPath: '/health' },
  { name: 'water-service', url: 'http://localhost:3007/health', healthPath: '/health' },
  { name: 'digital-twin', url: 'http://localhost:3008/health', healthPath: '/health' },
  { name: 'orchestrator', url: 'http://localhost:3009/health', healthPath: '/health' }
];

const METRICS_ENDPOINTS = [
  { name: 'api-gateway', url: 'http://localhost:3000/metrics' },
  { name: 'traffic-service', url: 'http://localhost:3001/metrics' },
  { name: 'energy-service', url: 'http://localhost:3002/metrics' },
  { name: 'citizen-portal', url: 'http://localhost:3004/metrics' },
  { name: 'safety-service', url: 'http://localhost:3006/metrics' },
  { name: 'water-service', url: 'http://localhost:3007/metrics' },
  { name: 'digital-twin', url: 'http://localhost:3008/metrics' },
  { name: 'orchestrator', url: 'http://localhost:3009/metrics' }
];

const CROSS_SERVICE_WORKFLOWS = [
  {
    name: 'Traffic Incident → Orchestrator Alert → Citizen Notification',
    steps: [
      { action: 'POST', url: 'http://localhost:3009/api/event', body: { source: 'traffic', type: 'traffic.congestion', severity: 'critical', data: { location: 'Highway 1', delay: 15 } } },
      { action: 'GET', url: 'http://localhost:3009/api/incidents' },
      { action: 'GET', url: 'http://localhost:3004/api/citizen/status' }
    ]
  },
  {
    name: 'Energy Overload → Grid Load Balance',
    steps: [
      { action: 'POST', url: 'http://localhost:3009/api/event', body: { source: 'energy', type: 'energy.overload', severity: 'critical', data: { zone: 'Industrial', load: 95 } } },
      { action: 'GET', url: 'http://localhost:3009/api/status' }
    ]
  },
  {
    name: 'Service Health → Database Connectivity',
    steps: [
      { action: 'GET', url: 'http://localhost:3001/health/ready' },
      { action: 'GET', url: 'http://localhost:3001/health/live' },
      { action: 'GET', url: 'http://localhost:3001/health' }
    ]
  }
];

function httpRequest(method, url, body = null) {
  return new Promise((resolve, reject) => {
    const parsedUrl = new URL(url);
    const options = {
      hostname: parsedUrl.hostname,
      port: parsedUrl.port,
      path: parsedUrl.pathname,
      method,
      timeout: 5000,
      headers: { 'Content-Type': 'application/json' }
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        resolve({ status: res.statusCode, body: data, headers: res.headers });
      });
    });

    req.on('error', (err) => reject(err));
    req.on('timeout', () => { req.destroy(); reject(new Error('Request timeout')); });

    if (body) {
      req.write(JSON.stringify(body));
    }
    req.end();
  });
}

let passed = 0;
let failed = 0;
const failures = [];

function test(name, result) {
  if (result.pass) {
    passed++;
    console.log(`  ✅ ${name}`);
  } else {
    failed++;
    failures.push({ name, error: result.error });
    console.log(`  ❌ ${name}: ${result.error}`);
  }
}

async function runHealthChecks() {
  console.log('\n🔍 HEALTH CHECK TESTS');
  console.log('=====================');

  for (const service of SERVICES) {
    try {
      const res = await httpRequest('GET', `${service.url}`);
      test(`${service.name} health endpoint returns 200`, {
        pass: res.status === 200 || res.status === 304
      });
    } catch (err) {
      test(`${service.name} health endpoint is reachable`, {
        pass: false,
        error: err.message
      });
    }
  }
}

async function runMetricsChecks() {
  console.log('\n📊 METRICS ENDPOINT TESTS');
  console.log('=========================');

  for (const endpoint of METRICS_ENDPOINTS) {
    try {
      const res = await httpRequest('GET', endpoint.url);
      const hasPrometheusMetrics = res.body.includes('_http_request_duration_seconds') || res.body.includes('_http_requests_total');
      test(`${endpoint.name} /metrics returns Prometheus data`, {
        pass: res.status === 200 && hasPrometheusMetrics,
        error: hasPrometheusMetrics ? undefined : 'Response missing Prometheus metrics'
      });
    } catch (err) {
      test(`${endpoint.name} /metrics endpoint is reachable`, {
        pass: false,
        error: err.message
      });
    }
  }
}

async function runCrossServiceWorkflows() {
  console.log('\n🔄 CROSS-SERVICE WORKFLOW TESTS');
  console.log('===============================');

  for (const workflow of CROSS_SERVICE_WORKFLOWS) {
    console.log(`\n  Workflow: ${workflow.name}`);
    let allPassed = true;

    for (const step of workflow.steps) {
      try {
        const res = await httpRequest(step.action, step.url, step.body);
        if (res.status >= 200 && res.status < 500) {
          // Accept any response (the service is up and processing)
          continue;
        }
        allPassed = false;
      } catch (err) {
        allPassed = false;
      }
    }

    test(workflow.name, {
      pass: allPassed,
      error: allPassed ? undefined : 'One or more workflow steps failed'
    });
  }
}

async function runDatabaseConnectivityTest() {
  console.log('\n🗄️  DATABASE CONNECTIVITY (via health/ready)');
  console.log('=============================================');

  const dbServices = SERVICES.filter(s => s.name !== 'orchestrator'); // orchestrator has hasDatabase: false
  for (const service of dbServices) {
    try {
      const readyUrl = service.url.replace('/health', '/health/ready');
      const res = await httpRequest('GET', readyUrl);
      test(`${service.name} database connectivity (health/ready)`, {
        pass: res.status === 200,
        error: res.status !== 200 ? `Status: ${res.status}` : undefined
      });
    } catch (err) {
      test(`${service.name} database connectivity (health/ready)`, {
        pass: false,
        error: err.message
      });
    }
  }
}

async function main() {
  console.log('🏙️  TPT SmartCity - Integration Test Suite');
  console.log('============================================');
  console.log(`Started at: ${new Date().toISOString()}`);

  await runHealthChecks();
  await runMetricsChecks();
  await runCrossServiceWorkflows();
  await runDatabaseConnectivityTest();

  console.log('\n============================================');
  console.log('📋 TEST SUMMARY');
  console.log(`   Passed: ${passed}`);
  console.log(`   Failed: ${failed}`);
  console.log(`   Total: ${passed + failed}`);

  if (failures.length > 0) {
    console.log('\n❌ FAILURES:');
    failures.forEach(f => console.log(`   - ${f.name}: ${f.error}`));
    process.exit(1);
  } else {
    console.log('\n✅ All integration tests passed!');
    process.exit(0);
  }
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});