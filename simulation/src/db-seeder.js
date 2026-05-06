const { Pool } = require('pg');
const path = require('path');
const fs = require('fs');

const pool = new Pool({
  host: process.env.DATABASE_HOST || 'localhost',
  database: 'tpt_smartcity',
  user: 'postgres',
  password: 'development_password_123',
  port: 5432
});

async function seedAllDomains() {
  console.log('🌱 Seeding ALL domains with comprehensive data...');

  try {
    // 1. Traffic domain
    await seedTrafficData();
    console.log('✅ Traffic domain seeded');

    // 2. Transit & Parking
    await seedTransitData();
    console.log('✅ Transit & Parking seeded');

    // 3. Energy
    await seedEnergyData();
    console.log('✅ Energy domain seeded');

    // 4. Environment
    await seedEnvironmentData();
    console.log('✅ Environment domain seeded');

    // 5. Safety
    await seedSafetyData();
    console.log('✅ Safety domain seeded');

    // 6. Digital Twin
    await seedDigitalTwinData();
    console.log('✅ Digital Twin seeded');

    console.log('🎉 ALL DOMAINS SEEDED SUCCESSFULLY!');
  } catch (err) {
    console.error('❌ Seeding failed:', err);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

async function seedTrafficData() {
  // Intersections (sample)
  await pool.query(`
    INSERT INTO intersections (id, name, latitude, longitude, zone) VALUES
    ('int-downtown-01', 'Main & 1st', 40.7128, -74.0060, 'downtown'),
    ('int-midtow-01', 'Broadway & 5th', 40.7140, -74.0040, 'midtown')
    ON CONFLICT (id) DO NOTHING
  `);

  // Traffic lights
  await pool.query(`
    INSERT INTO traffic_lights (id, intersection_id, direction, current_state) VALUES
    ('tl-main-n', 'int-downtown-01', 'north', 'green'),
    ('tl-main-s', 'int-downtown-01', 'south', 'red')
    ON CONFLICT (id) DO NOTHING
  `);

  // Recent sensor readings
  await pool.query(`
    INSERT INTO traffic_sensor_readings (sensor_id, vehicle_count, average_speed, occupancy_percent) VALUES
    ('sen-main-n', 12, 28.5, 45.2),
    ('sen-main-s', 8, 32.1, 38.7)
    ON CONFLICT DO NOTHING
  `);
}

async function seedTransitData() {
  // Transit stops
  await pool.query(`
    INSERT INTO transit_stops (id, name, latitude, longitude) VALUES
    ('stop-central', 'Central Station', 40.7128, -74.0060),
    ('stop-mall', 'Shopping Mall', 40.7140, -74.0040)
    ON CONFLICT (id) DO NOTHING
  `);

  // Transit routes
  await pool.query(`
    INSERT INTO transit_routes (id, name, route_number) VALUES
    ('route-101', 'Red Line', '101'),
    ('route-205', 'Blue Line', '205')
    ON CONFLICT (id) DO NOTHING
  `);

  // Transit vehicles
  await pool.query(`
    INSERT INTO transit_vehicles (id, route_id, last_latitude, last_longitude) VALUES
    ('bus-101', 'route-101', 40.7130, -74.0055),
    ('bus-205', 'route-205', 40.7150, -74.0030)
    ON CONFLICT (id) DO NOTHING
  `);
}

async function seedEnergyData() {
  // Energy zones
  await pool.query(`
    INSERT INTO energy_zones (id, name) VALUES
    ('zone-north', 'North District'),
    ('zone-downtown', 'Downtown')
    ON CONFLICT (id) DO NOTHING
  `);

  // Smart meters
  await pool.query(`
    INSERT INTO smart_meters (id, zone_id, meter_type) VALUES
    ('meter-001', 'zone-north', 'residential'),
    ('meter-002', 'zone-downtown', 'commercial')
    ON CONFLICT (id) DO NOTHING
  `);

  // Recent readings
  await pool.query(`
    INSERT INTO energy_consumption_readings (meter_id, usage_kwh) VALUES
    ('meter-001', 12.45),
    ('meter-002', 89.23)
    ON CONFLICT DO NOTHING
  `);
}

async function seedEnvironmentData() {
  // Air quality sensors
  await pool.query(`
    INSERT INTO air_quality_sensors (id, name, latitude, longitude) VALUES
    ('aq-downtown', 'Downtown Air Monitor', 40.7128, -74.0060)
    ON CONFLICT (id) DO NOTHING
  `);

  // Weather stations
  await pool.query(`
    INSERT INTO weather_stations (id, name, latitude, longitude) VALUES
    ('ws-central', 'Central Weather Station', 40.7128, -74.0060)
    ON CONFLICT (id) DO NOTHING
  `);
}

async function seedSafetyData() {
  // Safety dispatches
  await pool.query(`
    INSERT INTO safety_dispatches (id, type, location, status) VALUES
    ('dispatch-test', 'fire', 'Test Location', 'active')
    ON CONFLICT (id) DO NOTHING
  `);

  // Assembly points
  await pool.query(`
    INSERT INTO assembly_points (id, name, coordinates, capacity) VALUES
    ('ap-test', 'Test Assembly', '{"lat": 40.7128, "lng": -74.0060}', 500)
    ON CONFLICT (id) DO NOTHING
  `);
}

async function seedDigitalTwinData() {
  // Buildings
  await pool.query(`
    INSERT INTO digital_twin_buildings (id, name, type) VALUES
    ('bld-test', 'Test Building', 'public')
    ON CONFLICT (id) DO NOTHING
  `);

  // Sensors
  await pool.query(`
    INSERT INTO digital_twin_sensor_sync (id, sensor_type) VALUES
    ('dt-sensor-001', 'occupancy')
    ON CONFLICT (id) DO NOTHING
  `);
}

seedAllDomains();
