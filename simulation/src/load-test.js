const autocannon = require('autocannon');
const chalk = require('chalk');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const LOAD_TEST_DURATION = 30;
const CONCURRENT_CLIENTS = [10, 50, 100, 250, 500, 1000];

function runLoadTest(targetUrl, connections) {
  return new Promise((resolve) => {
    autocannon({
      url: targetUrl,
      connections: connections,
      duration: LOAD_TEST_DURATION,
      timeout: 10,
      pipelining: 1
    }, (err, result) => {
      if (err) {
        resolve({
          connections,
          success: false,
          error: err.message
        });
      } else {
        resolve({
          connections,
          success: true,
          latency: result.latency.average,
          requestsPerSecond: result.requests.average,
          totalRequests: result.requests.total,
          errors: result.errors,
          timeouts: result.timeouts,
          non2xx: result.non2xx
        });
      }
    });
  });
}

async function runFullLoadTest() {
  console.log(chalk.bold('⚡ TPT Smart City Load Testing'));
  console.log(chalk.dim('='.repeat(70)));
  console.log(`Testing against Digital Twin service on port 3008`);
  console.log(`Duration per test: ${LOAD_TEST_DURATION} seconds`);
  console.log();

  const results = [];
  const targetUrl = 'http://localhost:3008/api/state';

  for (const clients of CONCURRENT_CLIENTS) {
    console.log(chalk.blue(`Testing with ${clients} concurrent clients...`));
    
    const result = await runLoadTest(targetUrl, clients);
    results.push(result);

    if (result.success) {
      const status = result.errors === 0 ? chalk.green('PASS') : chalk.yellow('WARN');
      console.log(`${status}  ${clients.toString().padStart(5)} clients | ${result.latency.toFixed(2).padStart(8)}ms | ${Math.floor(result.requestsPerSecond).toString().padStart(5)} req/s | Errors: ${result.errors}`);
    } else {
      console.log(chalk.red(`FAIL  ${clients} clients | ${result.error}`));
      break;
    }
  }

  console.log();
  console.log(chalk.bold('📊 Load Test Summary'));
  console.log(chalk.dim('='.repeat(70)));

  const maxStable = results.findLast(r => r.success && r.errors === 0);
  if (maxStable) {
    console.log(chalk.green(`✅ Maximum stable load: ${maxStable.connections} concurrent clients`));
    console.log(`   Peak throughput: ${Math.floor(maxStable.requestsPerSecond)} requests/second`);
    console.log(`   Latency at peak: ${maxStable.latency.toFixed(2)}ms`);
  }
}

if (isMainThread) {
  runFullLoadTest().catch(console.error);
}