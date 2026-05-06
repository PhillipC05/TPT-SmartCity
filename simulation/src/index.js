const { faker } = require('@faker-js/faker');
const axios = require('axios');
const chalk = require('chalk');

const SIMULATION_INTERVAL = 1000;
const CITY_ZONES = 12;
const TOTAL_VEHICLES = 850;
const TOTAL_SENSORS = 1200;

const simulationState = {
  running: false,
  time: 0,
  vehicles: new Map(),
  sensors: new Map(),
  incidents: []
};

const serviceEndpoints = {
  traffic: 'http://localhost:3001',
  energy: 'http://localhost:3002',
  water: 'http://localhost:3003',
  safety: 'http://localhost:3004',
  environment: 'http://localhost:3005',
  digitalTwin: 'http://localhost:3008',
  orchestrator: 'http://localhost:3009'
};

function initializeSimulation() {
  console.log(chalk.blue('🏙️  Initializing City Simulation Engine'));
  
  // Generate simulated vehicles
  for (let i = 0; i < TOTAL_VEHICLES; i++) {
    simulationState.vehicles.set(`vehicle-${i}`, {
      id: `vehicle-${i}`,
      x: faker.location.longitude(),
      y: faker.location.latitude(),
      speed: Math.random() * 80,
      direction: Math.random() * 360,
      zone: Math.floor(Math.random() * CITY_ZONES)
    });
  }

  // Generate simulated sensors
  for (let i = 0; i < TOTAL_SENSORS; i++) {
    simulationState.sensors.set(`sensor-${i}`, {
      id: `sensor-${i}`,
      type: ['traffic', 'air', 'water', 'energy', 'noise'][Math.floor(Math.random() * 5)],
      zone: Math.floor(Math.random() * CITY_ZONES),
      value: 0,
      threshold: 75 + Math.random() * 20
    });
  }

  console.log(chalk.green(`✅ Generated ${TOTAL_VEHICLES} vehicles, ${TOTAL_SENSORS} sensors`));
}

function simulationStep() {
  simulationState.time++;

  // Update vehicle positions
  simulationState.vehicles.forEach(vehicle => {
    vehicle.x += (Math.random() - 0.5) * 0.001;
    vehicle.y += (Math.random() - 0.5) * 0.001;
    vehicle.speed = Math.max(0, Math.min(120, vehicle.speed + (Math.random() - 0.5) * 10));
  });

  // Update sensor readings
  simulationState.sensors.forEach(sensor => {
    sensor.value = Math.max(0, Math.min(100, sensor.value + (Math.random() - 0.5) * 8));
    
    // Random failure simulation
    if (Math.random() < 0.001) {
      sensor.value = 100;
      reportIncident(sensor);
    }
  });

  // Random incident generation
  if (Math.random() < 0.02) {
    generateRandomIncident();
  }

  broadcastSimulationState();
}

function reportIncident(sensor) {
  const incident = {
    id: faker.string.uuid(),
    type: `${sensor.type}.alert`,
    sensor: sensor.id,
    zone: sensor.zone,
    value: sensor.value,
    threshold: sensor.threshold,
    severity: sensor.value > 95 ? 'critical' : 'warning',
    timestamp: Date.now()
  };
  
  simulationState.incidents.push(incident);
  
  // Send to orchestrator
  axios.post(`${serviceEndpoints.orchestrator}/api/event`, incident)
    .catch(() => {});
}

function generateRandomIncident() {
  const incidentTypes = [
    'traffic.congestion', 'energy.overload', 'water.leak', 
    'environment.hazard', 'safety.emergency'
  ];
  
  const incident = {
    id: faker.string.uuid(),
    type: incidentTypes[Math.floor(Math.random() * incidentTypes.length)],
    zone: Math.floor(Math.random() * CITY_ZONES),
    severity: ['low', 'medium', 'high', 'critical'][Math.floor(Math.random() * 4)],
    timestamp: Date.now()
  };
  
  simulationState.incidents.push(incident);
  axios.post(`${serviceEndpoints.orchestrator}/api/event`, incident).catch(() => {});
}

function broadcastSimulationState() {
  // Update digital twin with current state
  const stateUpdate = {
    timestamp: Date.now(),
    vehicles: Array.from(simulationState.vehicles.values()).slice(0, 100),
    sensors: Array.from(simulationState.sensors.values()).slice(0, 200)
  };

  axios.post(`${serviceEndpoints.digitalTwin}/api/update/simulation/state`, stateUpdate)
    .catch(() => {});
}

function startSimulation() {
  if (simulationState.running) return;
  
  initializeSimulation();
  simulationState.running = true;
  
  console.log(chalk.green('🚀 City Simulation Engine started'));
  
  setInterval(() => {
    simulationStep();
    
    if (simulationState.time % 60 === 0) {
      console.log(chalk.blue(`⏱️  Simulation time: ${simulationState.time}s | Incidents: ${simulationState.incidents.length}`));
    }
  }, SIMULATION_INTERVAL);
}

const app = require('express')();
app.use(require('cors')());

app.get('/api/simulation/start', (req, res) => {
  startSimulation();
  res.json({ status: 'running', time: simulationState.time });
});

app.get('/api/simulation/state', (req, res) => {
  res.json({
    running: simulationState.running,
    time: simulationState.time,
    vehicles: simulationState.vehicles.size,
    sensors: simulationState.sensors.size,
    incidents: simulationState.incidents.length
  });
});

app.listen(3010, () => {
  console.log(chalk.blue('🧪 Simulation Service running on port 3010'));
  startSimulation();
});