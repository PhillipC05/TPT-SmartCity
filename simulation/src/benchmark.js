const autocannon = require('autocannon');
const chalk = require('chalk');
const { performance } = require('perf_hooks');

const services = [
  { name: 'Traffic Service', port: 3001, endpoint: '/api/status' },
  { name: 'Energy Service', port: 3002, endpoint: '/api/status' },
  { name: 'Water Service', port: 3003, endpoint: '/api/status' },
  { name: 'Safety Service', port: 3004, endpoint: '/api/status' },
  { name: 'Environment Service', port: 3005, endpoint: '/api/status' },
  { name: 'Digital Twin', port: 3008, endpoint: '/api/state' },
  { name: 'AI Orchestrator', port: 3009, endpoint: '/api/status' }
];

async function runBenchmark(service) {
  console.log(chalk.blue(`\n📊 Benchmarking ${service.name}...`));
  
  const start = performance.now();
  
  const result = await autocannon({
    url: `http://localhost:${service.port}${service.endpoint}`,
    connections: 10,
    duration: 5,
    pipelining: 1
  });

  const latency = result.latency.average;
  const requestsPerSecond = result.requests.average;
  const throughput = result.throughput.average / 1024;

  console.log(chalk.green(`✅ ${service.name}`));
  console.log(`   Avg Latency: ${latency.toFixed(2)}ms`);
  console.log(`   Requests/sec: ${requestsPerSecond.toFixed(0)}`);
  console.log(`   Throughput: ${throughput.toFixed(2)} KB/s`);
  console.log(`   Total Requests: ${result.requests.total}`);
  console.log(`   Errors: ${result.errors}`);

  return {
    service: service.name,
    latency,
    requestsPerSecond,
    throughput,
    errors: result.errors
  };
}

async function runAllBenchmarks() {
  console.log(chalk.bold('🚀 TPT Smart City Performance Benchmarking'));
  console.log(chalk.dim('='.repeat(60)));

  const results = [];
  
  for (const service of services) {
    try {
      const result = await runBenchmark(service);
      results.push(result);
    } catch (err) {
      console.log(chalk.red(`❌ ${service.name} failed: ${err.message}`));
    }
  }

  console.log(chalk.bold('\n📈 Benchmark Summary'));
  console.log(chalk.dim('='.repeat(60)));
  
  results.forEach(r => {
    const status = r.latency < 100 ? '✅' : r.latency < 300 ? '⚠️' : '❌';
    console.log(`${status} ${r.service.padEnd(20)} ${r.latency.toFixed(2).padStart(8)}ms  ${Math.floor(r.requestsPerSecond).toString().padStart(5)} req/s`);
  });

  const avgLatency = results.reduce((s, r) => s + r.latency, 0) / results.length;
  console.log(`\nSystem Average Latency: ${avgLatency.toFixed(2)}ms`);
}

runAllBenchmarks().catch(console.error);