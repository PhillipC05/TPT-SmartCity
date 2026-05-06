const { faker } = require('@faker-js/faker');
const fs = require('fs');
const path = require('path');
const cliProgress = require('cli-progress');
const chalk = require('chalk');

console.log(chalk.bold('📦 Generating Demo Dataset for TPT Smart City'));

const dataset = {
  generatedAt: Date.now(),
  version: '1.0.0',
  zones: [],
  buildings: [],
  sensors: [],
  vehicles: [],
  citizens: [],
  incidents: [],
  metrics: []
};

const TOTAL_ZONES = 12;
const TOTAL_BUILDINGS = 450;
const TOTAL_SENSORS = 1200;
const TOTAL_VEHICLES = 850;
const TOTAL_CITIZENS = 25000;
const TOTAL_INCIDENTS = 350;

const bar = new cliProgress.SingleBar({}, cliProgress.Presets.shades_classic);
const totalItems = TOTAL_ZONES + TOTAL_BUILDINGS + TOTAL_SENSORS + TOTAL_VEHICLES + TOTAL_CITIZENS + TOTAL_INCIDENTS;
let currentProgress = 0;

bar.start(totalItems, 0);

// Generate City Zones
for (let i = 0; i < TOTAL_ZONES; i++) {
  dataset.zones.push({
    id: `zone-${i}`,
    name: faker.location.city(),
    area: Math.random() * 1.5,
    population: Math.floor(Math.random() * 25000),
    latitude: faker.location.latitude(),
    longitude: faker.location.longitude()
  });
  currentProgress++;
  bar.update(currentProgress);
}

// Generate Buildings
for (let i = 0; i < TOTAL_BUILDINGS; i++) {
  dataset.buildings.push({
    id: `building-${i}`,
    zone: Math.floor(Math.random() * TOTAL_ZONES),
    type: ['residential', 'commercial', 'industrial', 'public'][Math.floor(Math.random() * 4)],
    floors: Math.floor(Math.random() * 25) + 1,
    height: Math.random() * 80,
    energyConsumption: Math.random() * 500,
    waterConsumption: Math.random() * 100
  });
  currentProgress++;
  bar.update(currentProgress);
}

// Generate Sensors
const sensorTypes = ['traffic', 'air-quality', 'water-quality', 'energy-meter', 'noise', 'weather'];
for (let i = 0; i < TOTAL_SENSORS; i++) {
  dataset.sensors.push({
    id: `sensor-${i}`,
    type: sensorTypes[Math.floor(Math.random() * sensorTypes.length)],
    zone: Math.floor(Math.random() * TOTAL_ZONES),
    status: Math.random() > 0.05 ? 'active' : 'maintenance',
    installedDate: faker.date.past({ years: 3 }).getTime()
  });
  currentProgress++;
  bar.update(currentProgress);
}

// Generate Vehicles
const vehicleTypes = ['car', 'bus', 'truck', 'emergency', 'public-transit'];
for (let i = 0; i < TOTAL_VEHICLES; i++) {
  dataset.vehicles.push({
    id: `vehicle-${i}`,
    type: vehicleTypes[Math.floor(Math.random() * vehicleTypes.length)],
    zone: Math.floor(Math.random() * TOTAL_ZONES),
    speed: Math.random() * 100,
    routeId: faker.string.uuid()
  });
  currentProgress++;
  bar.update(currentProgress);
}

// Generate Citizens
for (let i = 0; i < TOTAL_CITIZENS; i++) {
  dataset.citizens.push({
    id: faker.string.uuid(),
    zone: Math.floor(Math.random() * TOTAL_ZONES),
    ageGroup: Math.floor(Math.random() * 8),
    hasSmartDevice: Math.random() > 0.3
  });
  currentProgress++;
  bar.update(currentProgress);
}

// Generate Historical Incidents
const incidentTypes = ['traffic.accident', 'energy.outage', 'water.leak', 'environment.hazard', 'safety.emergency'];
for (let i = 0; i < TOTAL_INCIDENTS; i++) {
  dataset.incidents.push({
    id: faker.string.uuid(),
    type: incidentTypes[Math.floor(Math.random() * incidentTypes.length)],
    zone: Math.floor(Math.random() * TOTAL_ZONES),
    severity: ['low', 'medium', 'high', 'critical'][Math.floor(Math.random() * 4)],
    timestamp: faker.date.past({ years: 1 }).getTime(),
    duration: Math.random() * 1800
  });
  currentProgress++;
  bar.update(currentProgress);
}

bar.stop();

const outputPath = path.join(__dirname, '../../data/demo-dataset.json');
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, JSON.stringify(dataset, null, 2));

console.log(chalk.green('\n✅ Demo dataset generated successfully'));
console.log(`   Output: ${outputPath}`);
console.log(`   Total records: ${totalItems.toLocaleString()}`);
console.log(`   File size: ${(fs.statSync(outputPath).size / 1024 / 1024).toFixed(2)} MB`);