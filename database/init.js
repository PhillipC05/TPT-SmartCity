const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const pool = new Pool({
  host: process.env.DATABASE_HOST || 'localhost',
  port: process.env.DATABASE_PORT || 5432,
  database: process.env.DATABASE_NAME || 'tpt_smartcity',
  user: process.env.DATABASE_USER || 'postgres',
  password: process.env.DATABASE_PASSWORD || 'development_password_123',
});

async function initializeDatabase() {
  console.log('🗄️  Initializing Smart City Database...');
  
  try {
    // Read and execute schema
    const schemaPath = path.join(__dirname, 'schema.sql');
    const schema = fs.readFileSync(schemaPath, 'utf8');
    
    console.log('📋 Executing schema...');
    await pool.query(schema);
    
console.log('✅ Database schema created successfully');
    
    // Seed initial data
    await seedData();
    await seedEnergyData();
    await seedEnvironmentData();
    
    console.log('✅ Database initialization complete');

  } catch (error) {
    console.error('❌ Database initialization failed:', error.message);
    process.exit(1);
  } finally {
    await pool.end();
  }
}

async function seedData() {
  console.log('🌱 Seeding initial data...');
  
  // Seed intersections
  const intersections = [
    { id: 'int-001', name: 'Main Street & 1st Avenue', lat: 40.7128, lng: -74.0060, zone: 'downtown' },
    { id: 'int-002', name: 'Main Street & 2nd Avenue', lat: 40.7130, lng: -74.0055, zone: 'downtown' },
    { id: 'int-003', name: 'Broadway & 5th Street', lat: 40.7140, lng: -74.0040, zone: 'midtown' },
    { id: 'int-004', name: 'Oak Avenue & Pine Street', lat: 40.7150, lng: -74.0030, zone: 'midtown' },
    { id: 'int-005', name: 'River Road & Bridge Street', lat: 40.7160, lng: -74.0020, zone: 'waterfront' },
    { id: 'int-006', name: 'Highway 7 & Exit 14', lat: 40.7200, lng: -73.9900, zone: 'highway' },
    { id: 'int-007', name: 'Central Plaza', lat: 40.7110, lng: -74.0080, zone: 'downtown' },
    { id: 'int-008', name: 'University Drive & College Ave', lat: 40.7180, lng: -74.0010, zone: 'university' }
  ];
  
  for (const int of intersections) {
    await pool.query(
      `INSERT INTO intersections (id, name, latitude, longitude, zone) 
       VALUES ($1, $2, $3, $4, $5) 
       ON CONFLICT (id) DO NOTHING`,
      [int.id, int.name, int.lat, int.lng, int.zone]
    );
  }
  console.log(`  📍 ${intersections.length} intersections created`);
  
  // Seed traffic lights
  const trafficLights = [
    { id: 'tl-001', intId: 'int-001', dir: 'north', state: 'green', timer: 22 },
    { id: 'tl-002', intId: 'int-001', dir: 'south', state: 'green', timer: 22 },
    { id: 'tl-003', intId: 'int-001', dir: 'east', state: 'red', timer: 18 },
    { id: 'tl-004', intId: 'int-001', dir: 'west', state: 'red', timer: 18 },
    { id: 'tl-005', intId: 'int-002', dir: 'north', state: 'yellow', timer: 3 },
    { id: 'tl-006', intId: 'int-002', dir: 'south', state: 'yellow', timer: 3 },
    { id: 'tl-007', intId: 'int-002', dir: 'east', state: 'red', timer: 25 },
    { id: 'tl-008', intId: 'int-002', dir: 'west', state: 'red', timer: 25 },
    { id: 'tl-009', intId: 'int-003', dir: 'north', state: 'red', timer: 15 },
    { id: 'tl-010', intId: 'int-003', dir: 'south', state: 'red', timer: 15 },
    { id: 'tl-011', intId: 'int-003', dir: 'east', state: 'green', timer: 30 },
    { id: 'tl-012', intId: 'int-003', dir: 'west', state: 'green', timer: 30 },
    { id: 'tl-013', intId: 'int-004', dir: 'all', state: 'green', timer: 35 },
    { id: 'tl-014', intId: 'int-005', dir: 'north', state: 'red', timer: 12 },
    { id: 'tl-015', intId: 'int-005', dir: 'south', state: 'green', timer: 28 }
  ];
  
  for (const light of trafficLights) {
    await pool.query(
      `INSERT INTO traffic_lights (id, intersection_id, direction, current_state, timer_seconds) 
       VALUES ($1, $2, $3, $4, $5) 
       ON CONFLICT (id) DO NOTHING`,
      [light.id, light.intId, light.dir, light.state, light.timer]
    );
  }
  console.log(`  🚦 ${trafficLights.length} traffic lights created`);
  
  // Seed traffic sensors
  const sensors = [
    { id: 'sen-001', intId: 'int-001', type: 'vehicle', lane: 'northbound' },
    { id: 'sen-002', intId: 'int-001', type: 'vehicle', lane: 'southbound' },
    { id: 'sen-003', intId: 'int-001', type: 'pedestrian', lane: 'crosswalk-north' },
    { id: 'sen-004', intId: 'int-002', type: 'vehicle', lane: 'eastbound' },
    { id: 'sen-005', intId: 'int-002', type: 'vehicle', lane: 'westbound' },
    { id: 'sen-006', intId: 'int-003', type: 'vehicle', lane: 'northbound' },
    { id: 'sen-007', intId: 'int-003', type: 'bicycle', lane: 'bike-lane' },
    { id: 'sen-008', intId: 'int-004', type: 'vehicle', lane: 'all' },
    { id: 'sen-009', intId: 'int-005', type: 'vehicle', lane: 'bridge-approach' },
    { id: 'sen-010', intId: 'int-006', type: 'vehicle', lane: 'highway-east' }
  ];
  
  for (const sensor of sensors) {
    await pool.query(
      `INSERT INTO traffic_sensors (id, intersection_id, type, lane) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT (id) DO NOTHING`,
      [sensor.id, sensor.intId, sensor.type, sensor.lane]
    );
  }
  console.log(`  📡 ${sensors.length} traffic sensors created`);
  
  // Seed traffic incidents
  const incidents = [
    { 
      id: 'inc-001', 
      type: 'accident', 
      intId: 'int-006',
      lat: 40.7200, 
      lng: -73.9900,
      desc: 'Multi-vehicle collision on Highway 7',
      severity: 'high',
      status: 'active',
      reporter: 'system',
      vehicles: 47
    },
    { 
      id: 'inc-002', 
      type: 'congestion', 
      intId: 'int-002',
      lat: 40.7130, 
      lng: -74.0055,
      desc: 'Heavy traffic on Main Street between 1st and 3rd',
      severity: 'medium',
      status: 'active',
      reporter: 'sensor-002',
      vehicles: 112
    },
    { 
      id: 'inc-003', 
      type: 'road_closure', 
      intId: 'int-005',
      lat: 40.7160, 
      lng: -74.0020,
      desc: 'Bridge Street closed due to flooding',
      severity: 'critical',
      status: 'active',
      reporter: 'emergency-services',
      vehicles: 320
    }
  ];
  
  for (const inc of incidents) {
    await pool.query(
      `INSERT INTO traffic_incidents 
       (id, type, intersection_id, latitude, longitude, description, severity, status, reporter, vehicles_affected) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       ON CONFLICT (id) DO NOTHING`,
      [inc.id, inc.type, inc.intId, inc.lat, inc.lng, inc.desc, inc.severity, inc.status, inc.reporter, inc.vehicles]
    );
  }
  console.log(`  🚨 ${incidents.length} traffic incidents created`);
  
  // Seed transit routes
  const routes = [
    { id: 'route-001', name: 'Red Line', number: '101', color: 'red', type: 'bus', start: 'stop-001', end: 'stop-008', distance: 12.5, duration: 45, fare: 2.50 },
    { id: 'route-002', name: 'Blue Line', number: '205', color: 'blue', type: 'bus', start: 'stop-002', end: 'stop-009', distance: 18.2, duration: 60, fare: 2.50 },
    { id: 'route-003', name: 'Green Circle', number: '301', color: 'green', type: 'tram', start: 'stop-003', end: 'stop-007', distance: 8.7, duration: 30, fare: 1.75 },
    { id: 'route-004', name: 'Orange Express', number: 'EX1', color: 'orange', type: 'express', start: 'stop-001', end: 'stop-010', distance: 25.0, duration: 35, fare: 5.00 },
    { id: 'route-005', name: 'University Shuttle', number: 'U1', color: 'purple', type: 'bus', start: 'stop-008', end: 'stop-003', distance: 5.5, duration: 20, fare: 0.00 }
  ];
  
  for (const route of routes) {
    await pool.query(
      `INSERT INTO transit_routes 
       (id, name, route_number, color, type, start_stop_id, end_stop_id, total_distance_km, average_duration_minutes, fare) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) 
       ON CONFLICT (id) DO NOTHING`,
      [route.id, route.name, route.number, route.color, route.type, route.start, route.end, route.distance, route.duration, route.fare]
    );
  }
  console.log(`  🚌 ${routes.length} transit routes created`);
  
  // Seed transit stops
  const stops = [
    { id: 'stop-001', name: 'Central Station', lat: 40.7128, lng: -74.0060, zone: 'downtown', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, digital_display: true }) },
    { id: 'stop-002', name: 'Shopping Mall', lat: 40.7140, lng: -74.0040, zone: 'midtown', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true }) },
    { id: 'stop-003', name: 'University', lat: 40.7180, lng: -74.0010, zone: 'university', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, bike_rack: true }) },
    { id: 'stop-004', name: 'Hospital', lat: 40.7150, lng: -74.0030, zone: 'midtown', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, emergency_phone: true }) },
    { id: 'stop-005', name: 'Airport Terminal', lat: 40.7300, lng: -73.9800, zone: 'airport', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, digital_display: true, wifi: true }) },
    { id: 'stop-006', name: 'Waterfront Park', lat: 40.7160, lng: -74.0020, zone: 'waterfront', facilities: JSON.stringify({ shelter: true, bench: true, lighting: true, bike_rack: true }) },
    { id: 'stop-007', name: 'Sports Arena', lat: 40.7110, lng: -74.0080, zone: 'downtown', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, digital_display: true }) },
    { id: 'stop-008', name: 'Residential Heights', lat: 40.7200, lng: -73.9950, zone: 'residential', facilities: JSON.stringify({ shelter: true, bench: true, lighting: true }) },
    { id: 'stop-009', name: 'Industrial Park', lat: 40.7250, lng: -73.9850, zone: 'industrial', facilities: JSON.stringify({ shelter: true, lighting: true }) },
    { id: 'stop-010', name: 'Convention Center', lat: 40.7100, lng: -74.0100, zone: 'downtown', facilities: JSON.stringify({ shelter: true, bench: true, wheelchair: true, lighting: true, digital_display: true, wifi: true }) }
  ];
  
  for (const stop of stops) {
    await pool.query(
      `INSERT INTO transit_stops 
       (id, name, latitude, longitude, zone, facilities, is_accessible) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       ON CONFLICT (id) DO NOTHING`,
      [stop.id, stop.name, stop.lat, stop.lng, stop.zone, stop.facilities, true]
    );
  }
  console.log(`  🚏 ${stops.length} transit stops created`);
  
  // Seed route stops
  const routeStops = [
    { route: 'route-001', stop: 'stop-001', seq: 1, dist: 0 },
    { route: 'route-001', stop: 'stop-007', seq: 2, dist: 3.2 },
    { route: 'route-001', stop: 'stop-002', seq: 3, dist: 6.8 },
    { route: 'route-001', stop: 'stop-004', seq: 4, dist: 9.5 },
    { route: 'route-001', stop: 'stop-008', seq: 5, dist: 12.5 },
    { route: 'route-002', stop: 'stop-002', seq: 1, dist: 0 },
    { route: 'route-002', stop: 'stop-006', seq: 2, dist: 5.1 },
    { route: 'route-002', stop: 'stop-009', seq: 3, dist: 18.2 },
    { route: 'route-003', stop: 'stop-003', seq: 1, dist: 0 },
    { route: 'route-003', stop: 'stop-004', seq: 2, dist: 2.5 },
    { route: 'route-003', stop: 'stop-007', seq: 3, dist: 8.7 },
    { route: 'route-004', stop: 'stop-001', seq: 1, dist: 0 },
    { route: 'route-004', stop: 'stop-005', seq: 2, dist: 25.0 }
  ];
  
  for (const rs of routeStops) {
    await pool.query(
      `INSERT INTO route_stops (route_id, stop_id, sequence_order, distance_from_start) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT DO NOTHING`,
      [rs.route, rs.stop, rs.seq, rs.dist]
    );
  }
  console.log(`  🛤️  ${routeStops.length} route stops linked`);
  
  // Seed transit vehicles
  const vehicles = [
    { id: 'bus-12', route: 'route-001', type: 'bus', capacity: 45, plate: 'BUS-1012', lat: 40.7130, lng: -74.0055, speed: 25, heading: 90, nextStop: 'stop-002', eta: 3, passengers: 23 },
    { id: 'bus-27', route: 'route-002', type: 'bus', capacity: 60, plate: 'BUS-2027', lat: 40.7145, lng: -74.0035, speed: 18, heading: 180, nextStop: 'stop-006', eta: 7, passengers: 41 },
    { id: 'tram-05', route: 'route-003', type: 'tram', capacity: 120, plate: 'TRM-3005', lat: 40.7170, lng: -74.0020, speed: 30, heading: 270, nextStop: 'stop-004', eta: 1, passengers: 68 },
    { id: 'bus-41', route: 'route-004', type: 'bus', capacity: 55, plate: 'BUS-EX41', lat: 40.7185, lng: -74.0005, speed: 45, heading: 45, nextStop: 'stop-005', eta: 12, passengers: 17 },
    { id: 'bus-08', route: 'route-005', type: 'bus', capacity: 30, plate: 'BUS-U008', lat: 40.7190, lng: -73.9980, speed: 20, heading: 135, nextStop: 'stop-003', eta: 5, passengers: 12 }
  ];
  
  for (const v of vehicles) {
    await pool.query(
      `INSERT INTO transit_vehicles 
       (id, route_id, vehicle_type, capacity, license_plate, last_latitude, last_longitude, current_speed, heading, next_stop_id, eta_next_stop, passenger_count) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12) 
       ON CONFLICT (id) DO NOTHING`,
      [v.id, v.route, v.type, v.capacity, v.plate, v.lat, v.lng, v.speed, v.heading, v.nextStop, v.eta, v.passengers]
    );
  }
  console.log(`  🚎 ${vehicles.length} transit vehicles created`);
  
  // Seed parking lots
  const lots = [
    { id: 'park-01', name: 'Downtown Garage', address: '123 Main St', lat: 40.7128, lng: -74.0060, zone: 'downtown', capacity: 450, types: ['car', 'motorcycle', 'electric'], type: 'garage' },
    { id: 'park-02', name: 'Station Lot', address: '456 Station Ave', lat: 40.7140, lng: -74.0040, zone: 'midtown', capacity: 200, types: ['car'], type: 'surface' },
    { id: 'park-03', name: 'Mall Parking', address: '789 Mall Blvd', lat: 40.7145, lng: -74.0035, zone: 'midtown', capacity: 800, types: ['car', 'motorcycle', 'truck', 'electric'], type: 'surface' },
    { id: 'park-04', name: 'Waterfront Lot', address: '321 River Rd', lat: 40.7160, lng: -74.0020, zone: 'waterfront', capacity: 120, types: ['car', 'motorcycle'], type: 'surface' },
    { id: 'park-05', name: 'University Deck', address: '555 Campus Dr', lat: 40.7180, lng: -74.0010, zone: 'university', capacity: 350, types: ['car', 'motorcycle', 'bicycle'], type: 'garage' }
  ];
  
  for (const lot of lots) {
    await pool.query(
      `INSERT INTO parking_lots 
       (id, name, address, latitude, longitude, zone, total_capacity, vehicle_types_allowed, lot_type) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
       ON CONFLICT (id) DO NOTHING`,
      [lot.id, lot.name, lot.address, lot.lat, lot.lng, lot.zone, lot.capacity, lot.types, lot.type]
    );
  }
  console.log(`  🅿️  ${lots.length} parking lots created`);
  
  // Seed parking rates
  const rates = [
    { lot: 'park-01', type: 'hourly', base: 2.50, max: 25.00 },
    { lot: 'park-02', type: 'hourly', base: 1.75, max: 15.00 },
    { lot: 'park-03', type: 'hourly', base: 0.00, incremental: 1.50, max: 20.00 },
    { lot: 'park-04', type: 'hourly', base: 3.00, max: 30.00 },
    { lot: 'park-05', type: 'hourly', base: 1.00, max: 10.00 }
  ];
  
  for (const rate of rates) {
    await pool.query(
      `INSERT INTO parking_rates (lot_id, rate_type, base_rate, max_daily_rate) 
       VALUES ($1, $2, $3, $4) 
       ON CONFLICT DO NOTHING`,
      [rate.lot, rate.type, rate.base, rate.max]
    );
  }
  console.log(`  💰 ${rates.length} parking rate plans created`);
  
  // Seed parking spaces
  const spaces = [];
  let spaceCounter = 1;
  for (const lot of lots) {
    const spaceCount = Math.min(lot.capacity, 20); // Create 20 spaces per lot for demo
    for (let i = 1; i <= spaceCount; i++) {
      const spaceType = i === 1 ? 'handicapped' : i === 2 ? 'electric' : i === 3 ? 'motorcycle' : 'standard';
      const status = Math.random() > 0.3 ? 'available' : 'occupied';
      spaces.push({
        id: `${lot.id}-sp-${String(i).padStart(3, '0')}`,
        lotId: lot.id,
        num: `${i}`,
        type: spaceType,
        status: status
      });
    }
  }
  
  for (const space of spaces) {
    await pool.query(
      `INSERT INTO parking_spaces (id, lot_id, space_number, space_type, status) 
       VALUES ($1, $2, $3, $4, $5) 
       ON CONFLICT (id) DO NOTHING`,
      [space.id, space.lotId, space.num, space.type, space.status]
    );
  }
  console.log(`  🚗 ${spaces.length} parking spaces created`);
  
  console.log('✅ Seeding complete!');
}

async function seedEnergyData() {
  console.log('🔋 Seeding energy monitoring data...');
  
  // Seed energy zones
  const zones = [
    { id: 'zone-north', name: 'North District', desc: 'Residential and commercial mix', peak: 45000, avg: 28500, meters: 320 },
    { id: 'zone-south', name: 'South Industrial', desc: 'Heavy industrial zone', peak: 125000, avg: 78000, meters: 85 },
    { id: 'zone-east', name: 'East Residential', desc: 'Primarily residential', peak: 28000, avg: 16500, meters: 540 },
    { id: 'zone-west', name: 'West Downtown', desc: 'Commercial and retail core', peak: 62000, avg: 41000, meters: 210 }
  ];
  
  for (const zone of zones) {
    await pool.query(
      `INSERT INTO energy_zones (id, name, description, peak_demand_kw, average_usage_kw, total_meters) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       ON CONFLICT (id) DO NOTHING`,
      [zone.id, zone.name, zone.desc, zone.peak, zone.avg, zone.meters]
    );
  }
  console.log(`  ⚡ ${zones.length} energy zones created`);
  
  // Seed smart meters
  const meters = [
    { id: 'meter-res-001', zone: 'zone-east', type: 'residential', loc: '124 Oak Street', lat: 40.7200, lng: -73.9950, peak: 12, volt: '240V' },
    { id: 'meter-res-002', zone: 'zone-east', type: 'residential', loc: '126 Oak Street', lat: 40.7202, lng: -73.9952, peak: 10, volt: '240V' },
    { id: 'meter-res-003', zone: 'zone-east', type: 'residential', loc: '128 Oak Street', lat: 40.7204, lng: -73.9954, peak: 15, volt: '240V' },
    { id: 'meter-res-004', zone: 'zone-east', type: 'residential', loc: '130 Oak Street', lat: 40.7206, lng: -73.9956, peak: 11, volt: '240V' },
    { id: 'meter-res-005', zone: 'zone-east', type: 'residential', loc: '132 Oak Street', lat: 40.7208, lng: -73.9958, peak: 9, volt: '120V' },
    { id: 'meter-res-006', zone: 'zone-north', type: 'residential', loc: '456 Maple Ave', lat: 40.7180, lng: -73.9980, peak: 14, volt: '240V' },
    { id: 'meter-res-007', zone: 'zone-north', type: 'residential', loc: '458 Maple Ave', lat: 40.7182, lng: -73.9982, peak: 12, volt: '240V' },
    { id: 'meter-res-008', zone: 'zone-north', type: 'residential', loc: '460 Maple Ave', lat: 40.7184, lng: -73.9984, peak: 8, volt: '120V' },
    { id: 'meter-com-001', zone: 'zone-west', type: 'commercial', loc: 'Main Street Plaza', lat: 40.7128, lng: -74.0060, peak: 150, volt: '480V' },
    { id: 'meter-com-002', zone: 'zone-west', type: 'commercial', loc: 'Downtown Mall', lat: 40.7130, lng: -74.0058, peak: 220, volt: '480V' },
    { id: 'meter-com-003', zone: 'zone-west', type: 'commercial', loc: 'Commerce Tower', lat: 40.7132, lng: -74.0056, peak: 180, volt: '480V' },
    { id: 'meter-com-004', zone: 'zone-north', type: 'commercial', loc: 'North Shopping Center', lat: 40.7170, lng: -73.9970, peak: 120, volt: '480V' },
    { id: 'meter-com-005', zone: 'zone-north', type: 'commercial', loc: 'Business Park A', lat: 40.7172, lng: -73.9972, peak: 95, volt: '480V' },
    { id: 'meter-ind-001', zone: 'zone-south', type: 'industrial', loc: 'Factory Complex A', lat: 40.7250, lng: -73.9850, peak: 2500, volt: '480V' },
    { id: 'meter-ind-002', zone: 'zone-south', type: 'industrial', loc: 'Factory Complex B', lat: 40.7252, lng: -73.9852, peak: 1800, volt: '480V' },
    { id: 'meter-ind-003', zone: 'zone-south', type: 'industrial', loc: 'Manufacturing Plant 1', lat: 40.7254, lng: -73.9854, peak: 3200, volt: '480V' },
    { id: 'meter-ind-004', zone: 'zone-south', type: 'industrial', loc: 'Steel Works', lat: 40.7256, lng: -73.9856, peak: 4500, volt: '480V' },
    { id: 'meter-ind-005', zone: 'zone-south', type: 'industrial', loc: 'Chemical Plant', lat: 40.7258, lng: -73.9858, peak: 2100, volt: '480V' },
    { id: 'meter-ind-006', zone: 'zone-south', type: 'industrial', loc: 'Logistics Hub', lat: 40.7260, lng: -73.9860, peak: 1200, volt: '480V' }
  ];
  
  for (const m of meters) {
    await pool.query(
      `INSERT INTO smart_meters (id, zone_id, meter_type, location, latitude, longitude, peak_capacity_kw, voltage_rating, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [m.id, m.zone, m.type, m.loc, m.lat, m.lng, m.peak, m.volt]
    );
  }
  console.log(`  📊 ${meters.length} smart meters created`);
  
  // Seed energy consumption readings (historical)
  const readings = [
    { meter: 'meter-res-001', usage: 12.45, volt: 239.5, amp: 51.9, pf: 0.95, demand: 12.4 },
    { meter: 'meter-res-002', usage: 9.82, volt: 240.1, amp: 40.9, pf: 0.92, demand: 9.8 },
    { meter: 'meter-res-003', usage: 15.12, volt: 238.8, amp: 63.3, pf: 0.94, demand: 15.1 },
    { meter: 'meter-com-001', usage: 67.35, volt: 479.2, amp: 81.1, pf: 0.88, demand: 67.2 },
    { meter: 'meter-com-002', usage: 89.45, volt: 478.5, amp: 107.8, pf: 0.87, demand: 89.3 },
    { meter: 'meter-ind-001', usage: 1567.23, volt: 479.8, amp: 1888.2, pf: 0.85, demand: 1565.0 },
    { meter: 'meter-ind-003', usage: 2156.78, volt: 477.5, amp: 2604.3, pf: 0.86, demand: 2150.0 }
  ];
  
  for (const r of readings) {
    await pool.query(
      `INSERT INTO energy_consumption_readings (meter_id, usage_kwh, voltage, current_amps, power_factor, demand_kw) 
       VALUES ($1, $2, $3, $4, $5, $6) 
       ON CONFLICT DO NOTHING`,
      [r.meter, r.usage, r.volt, r.amp, r.pf, r.demand]
    );
  }
  console.log(`  📈 ${readings.length} energy readings seeded`);
  
  // Seed grid load data
  const gridLoads = [
    { zone: 'zone-north', load: 28.5, cap: 50, margin: 43.0, status: 'normal', freq: 60.02, volt: 13.8, sub: 'North Substation A' },
    { zone: 'zone-south', load: 78.2, cap: 120, margin: 34.8, status: 'warning', freq: 59.98, volt: 34.5, sub: 'South Industrial Sub' },
    { zone: 'zone-east', load: 16.4, cap: 35, margin: 53.1, status: 'normal', freq: 60.01, volt: 13.8, sub: 'East Residential Sub' },
    { zone: 'zone-west', load: 41.8, cap: 70, margin: 40.3, status: 'normal', freq: 60.00, volt: 13.8, sub: 'Downtown Substation' }
  ];
  
  for (const g of gridLoads) {
    await pool.query(
      `INSERT INTO grid_load (zone_id, current_load_mw, capacity_mw, reserve_margin, status, frequency_hz, voltage_level_kv, substation_name) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       ON CONFLICT DO NOTHING`,
      [g.zone, g.load, g.cap, g.margin, g.status, g.freq, g.volt, g.sub]
    );
  }
  console.log(`  ⚡ ${gridLoads.length} grid load records created`);
  
  // Seed renewable energy sources
  const renewables = [
    { id: 'solar-01', type: 'solar', name: 'Downtown Solar Array', loc: 'West District Rooftop', lat: 40.7128, lng: -74.0060, cap: 650, out: 487.5, eff: 75.0, weather: 'excellent', zone: 'zone-west' },
    { id: 'solar-02', type: 'solar', name: 'North Community Solar', loc: 'North District Park', lat: 40.7180, lng: -73.9980, cap: 320, out: 208.0, eff: 65.0, weather: 'good', zone: 'zone-north' },
    { id: 'solar-03', type: 'solar', name: 'East Residential Solar', loc: 'East District Complex', lat: 40.7200, lng: -73.9950, cap: 180, out: 99.0, eff: 55.0, weather: 'fair', zone: 'zone-east' },
    { id: 'wind-01', type: 'wind', name: 'South Wind Farm', loc: 'South District Fields', lat: 40.7300, lng: -73.9800, cap: 400, out: 320.0, eff: 80.0, weather: 'excellent', zone: 'zone-south' },
    { id: 'wind-02', type: 'wind', name: 'East Wind Turbines', loc: 'East District Hills', lat: 40.7220, lng: -73.9900, cap: 200, out: 110.0, eff: 55.0, weather: 'fair', zone: 'zone-east' }
  ];
  
  for (const r of renewables) {
    await pool.query(
      `INSERT INTO renewable_energy_sources (id, source_type, name, location, latitude, longitude, capacity_kw, current_output_kw, efficiency_percent, weather_factor, grid_zone_id, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [r.id, r.type, r.name, r.loc, r.lat, r.lng, r.cap, r.out, r.eff, r.weather, r.zone]
    );
  }
  console.log(`  🌱 ${renewables.length} renewable energy sources created`);
  
  // Seed demand response events
  const demandEvents = [
    { id: 'dr-2026-0428-01', type: 'peak_shaving', zone: 'zone-west', status: 'active', start: new Date(Date.now() - 1800000), end: new Date(Date.now() + 7200000), target: 12.5, actual: 9.8, meters: 45, rate: 0.50, desc: 'Reduce peak load during evening demand' },
    { id: 'dr-2026-0428-02', type: 'frequency_regulation', zone: 'zone-south', status: 'active', start: new Date(Date.now() - 900000), end: new Date(Date.now() + 3600000), target: 8.0, actual: 6.2, meters: 28, rate: 0.75, desc: 'Grid frequency stabilization event' },
    { id: 'dr-2026-0428-03', type: 'economic', zone: 'zone-north', status: 'scheduled', start: new Date(Date.now() + 3600000), end: new Date(Date.now() + 10800000), target: 5.0, actual: null, meters: 15, rate: 0.30, desc: 'Economic load shifting for lower rates' }
  ];
  
  for (const e of demandEvents) {
    await pool.query(
      `INSERT INTO demand_response_events (id, event_type, zone_id, status, start_time, end_time, target_reduction_mw, actual_reduction_mw, participating_meters, incentive_rate, description) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) 
       ON CONFLICT (id) DO NOTHING`,
      [e.id, e.type, e.zone, e.status, e.start, e.end, e.target, e.actual, e.meters, e.rate, e.desc]
    );
  }
  console.log(`  🔄 ${demandEvents.length} demand response events created`);
  
  // Seed carbon footprint data
  const carbonData = [
    { zone: 'zone-north', intensity: 245, gen: 45.2, emissions: 11074, ren: 32.5, fos: 55.0, nuc: 12.5, target: 200 },
    { zone: 'zone-south', intensity: 312, gen: 178.5, emissions: 55692, ren: 15.0, fos: 75.0, nuc: 10.0, target: 250 },
    { zone: 'zone-east', intensity: 198, gen: 28.3, emissions: 5603, ren: 48.0, fos: 40.0, nuc: 12.0, target: 180 },
    { zone: 'zone-west', intensity: 267, gen: 62.8, emissions: 16768, ren: 28.0, fos: 60.0, nuc: 12.0, target: 220 }
  ];
  
  for (const c of carbonData) {
    await pool.query(
      `INSERT INTO carbon_footprint (zone_id, intensity_gco2_per_kwh, total_generation_mwh, total_emissions_kgco2, renewable_percentage, fossil_percentage, nuclear_percentage, target_intensity) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
       ON CONFLICT DO NOTHING`,
      [c.zone, c.intensity, c.gen, c.emissions, c.ren, c.fos, c.nuc, c.target]
    );
  }
  console.log(`  🌍 ${carbonData.length} carbon footprint records created`);
  
  // Seed load forecasts
  const now = new Date();
  const forecasts = [];
  for (let i = 0; i < 24; i++) {
    const hour = new Date(now.getTime() + i * 3600000);
    const baseLoad = 180 + Math.sin((hour.getHours() - 6) * 0.25) * 60;
    forecasts.push({
      zone: i % 2 === 0 ? 'zone-north' : 'zone-west',
      hour: hour.toISOString(),
      load: Math.round((baseLoad + (Math.random() * 30 - 15)) * 100) / 100,
      conf: 85 + Math.floor(Math.random() * 12),
      weather: 1.0 + (Math.random() * 0.1 - 0.05)
    });
  }
  
  for (const f of forecasts) {
    await pool.query(
      `INSERT INTO load_forecasts (zone_id, forecast_hour, predicted_load_mw, confidence_percent, weather_adjustment_factor, model_version) 
       VALUES ($1, $2, $3, $4, $5, 'v2.1') 
       ON CONFLICT DO NOTHING`,
      [f.zone, f.hour, f.load, f.conf, f.weather]
    );
  }
  console.log(`  📊 ${forecasts.length} load forecasts created`);
  
  // Seed energy alerts
  const alerts = [
    { id: 'alert-001', type: 'peak_demand', severity: 'medium', zone: 'zone-west', meter: null, msg: 'Peak demand approaching 85% of capacity', status: 'active' },
    { id: 'alert-002', type: 'grid_overload', severity: 'high', zone: 'zone-south', meter: null, msg: 'Industrial zone load exceeding planned threshold', status: 'active' },
    { id: 'alert-003', type: 'renewable_drop', severity: 'low', zone: 'zone-east', meter: null, msg: 'Solar output reduced due to cloud cover', status: 'acknowledged' }
  ];
  
  for (const a of alerts) {
    await pool.query(
      `INSERT INTO energy_alerts (id, alert_type, severity, zone_id, meter_id, message, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7) 
       ON CONFLICT (id) DO NOTHING`,
      [a.id, a.type, a.severity, a.zone, a.meter, a.msg, a.status]
    );
  }
  console.log(`  🔔 ${alerts.length} energy alerts created`);
  console.log('✅ Energy data seeding complete!');
}

async function seedEnvironmentData() {
  console.log('🌍 Seeding environment monitoring data...');
  
  // Seed air quality sensors
  const airSensors = [
    { id: 'aq-north-001', name: 'Northern District AQ Monitor', location: 'Northern District', lat: 40.7180, lng: -73.9980, zone: 'north', pm25: 12.4, pm10: 21.7, o3: 45, no2: 18, so2: 3, co: 0.4, aqi: 42 },
    { id: 'aq-central-001', name: 'City Center AQ Monitor', location: 'City Center', lat: 40.7128, lng: -74.0060, zone: 'downtown', pm25: 35.2, pm10: 58.3, o3: 72, no2: 42, so2: 8, co: 1.2, aqi: 78 },
    { id: 'aq-industrial-001', name: 'Industrial Park AQ Monitor', location: 'Industrial Park', lat: 40.7250, lng: -73.9850, zone: 'industrial', pm25: 52.7, pm10: 89.1, o3: 65, no2: 67, so2: 15, co: 2.1, aqi: 112 },
    { id: 'aq-west-001', name: 'Western Residential AQ', location: 'Western Residential', lat: 40.7160, lng: -74.0020, zone: 'west', pm25: 8.9, pm10: 15.4, o3: 38, no2: 11, so2: 2, co: 0.2, aqi: 28 },
    { id: 'aq-river-001', name: 'Riverside Park AQ', location: 'Riverside Park', lat: 40.7160, lng: -74.0040, zone: 'waterfront', pm25: 11.3, pm10: 19.2, o3: 41, no2: 14, so2: 1, co: 0.3, aqi: 35 }
  ];
  
  for (const s of airSensors) {
    const status = s.aqi <= 50 ? 'good' : s.aqi <= 100 ? 'moderate' : 'unhealthy-sensitive';
    await pool.query(
      `INSERT INTO air_quality_sensors (id, name, location, latitude, longitude, zone, pm25, pm10, o3, no2, so2, co, aqi, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.location, s.lat, s.lng, s.zone, s.pm25, s.pm10, s.o3, s.no2, s.so2, s.co, s.aqi, status]
    );
  }
  console.log(`  🌬️ ${airSensors.length} air quality sensors created`);
  
  // Seed noise sensors
  const noiseSensors = [
    { id: 'noise-res-001', name: 'Residential Zone A Monitor', location: 'Residential Zone A', lat: 40.7200, lng: -73.9950, zone: 'residential', current: 42, max: 57, min: 35, avg: 46, status: 'normal' },
    { id: 'noise-city-001', name: 'Main Street Downtown', location: 'Main Street Downtown', lat: 40.7128, lng: -74.0060, zone: 'downtown', current: 72, max: 84, min: 58, avg: 71, status: 'high' },
    { id: 'noise-industry-001', name: 'Industrial Area Monitor', location: 'Industrial Area', lat: 40.7250, lng: -73.9850, zone: 'industrial', current: 68, max: 79, min: 61, avg: 70, status: 'acceptable' },
    { id: 'noise-hospital-001', name: 'General Hospital Zone', location: 'General Hospital Zone', lat: 40.7150, lng: -74.0030, zone: 'midtown', current: 38, max: 45, min: 32, avg: 39, status: 'normal' },
    { id: 'noise-school-001', name: 'School District Monitor', location: 'School District', lat: 40.7180, lng: -74.0010, zone: 'university', current: 51, max: 62, min: 43, avg: 54, status: 'normal' },
    { id: 'noise-nightclub-001', name: 'Entertainment District', location: 'Entertainment District', lat: 40.7110, lng: -74.0080, zone: 'downtown', current: 85, max: 97, min: 71, avg: 82, status: 'excessive' }
  ];
  
  for (const s of noiseSensors) {
    await pool.query(
      `INSERT INTO noise_sensors (id, name, location, latitude, longitude, zone, current_db, max_db, min_db, avg_db, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.location, s.lat, s.lng, s.zone, s.current, s.max, s.min, s.avg, s.status]
    );
  }
  console.log(`  🔊 ${noiseSensors.length} noise sensors created`);
  
  // Seed weather stations
  const weatherStations = [
    { id: 'ws-central', name: 'City Central Weather Station', location: 'City Center', lat: 40.7128, lng: -74.0060, elevation: 15, temp: 18.7, feels: 17.2, humidity: 68, pressure: 1013, wind: 12.4, dir: 'NW', gust: 18, precip: 0, cloud: 35, uv: 4, vis: 12 },
    { id: 'ws-north', name: 'North District Weather', location: 'North District', lat: 40.7180, lng: -73.9980, elevation: 25, temp: 16.2, feels: 14.8, humidity: 72, pressure: 1015, wind: 8.5, dir: 'N', gust: 12, precip: 0, cloud: 45, uv: 3, vis: 15 },
    { id: 'ws-south', name: 'South Industrial Weather', location: 'South Industrial', lat: 40.7250, lng: -73.9850, elevation: 8, temp: 19.5, feels: 18.1, humidity: 65, pressure: 1011, wind: 15.2, dir: 'SW', gust: 22, precip: 0, cloud: 25, uv: 5, vis: 10 }
  ];
  
  for (const s of weatherStations) {
    await pool.query(
      `INSERT INTO weather_stations (id, name, location, latitude, longitude, elevation, temperature, feels_like, humidity, pressure, wind_speed, wind_direction, wind_gust, precipitation, cloud_cover, uv_index, visibility, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [s.id, s.name, s.location, s.lat, s.lng, s.elevation, s.temp, s.feels, s.humidity, s.pressure, s.wind, s.dir, s.gust, s.precip, s.cloud, s.uv, s.vis]
    );
  }
  console.log(`  🌤️ ${weatherStations.length} weather stations created`);
  
  // Seed weather forecasts
  const forecasts = [];
  const conditions = ['Sunny', 'Partly Cloudy', 'Cloudy', 'Rain', 'Showers'];
  for (const ws of weatherStations) {
    for (let i = 0; i < 5; i++) {
      const date = new Date();
      date.setDate(date.getDate() + i);
      const cond = conditions[Math.floor(Math.random() * conditions.length)];
      forecasts.push({
        station: ws.id,
        date: date.toISOString().split('T')[0],
        high: Math.round(15 + Math.random() * 10),
        low: Math.round(8 + Math.random() * 5),
        condition: cond,
        rain: cond === 'Rain' || cond === 'Showers' ? 70 + Math.floor(Math.random() * 30) : Math.floor(Math.random() * 20),
        humMin: 50 + Math.floor(Math.random() * 15),
        humMax: 75 + Math.floor(Math.random() * 20),
        wind: Math.round(5 + Math.random() * 15)
      });
    }
  }
  
  for (const f of forecasts) {
    await pool.query(
      `INSERT INTO weather_forecast (station_id, forecast_date, high_temp, low_temp, condition, rain_chance, humidity_min, humidity_max, wind_speed) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) 
       ON CONFLICT DO NOTHING`,
      [f.station, f.date, f.high, f.low, f.condition, f.rain, f.humMin, f.humMax, f.wind]
    );
  }
  console.log(`  ⛅ ${forecasts.length} weather forecasts created`);
  
  // Seed flood monitoring points
  const floodPoints = [
    { id: 'river-main-001', name: 'Main River Bridge', location: 'Main River Bridge', lat: 40.7160, lng: -74.0020, level: 2.4, warning: 3.8, critical: 5.2, trend: 'stable', status: 'safe' },
    { id: 'river-tributary-001', name: 'West Tributary', location: 'West Tributary', lat: 40.7220, lng: -73.9900, level: 1.8, warning: 2.9, critical: 4.1, trend: 'rising', status: 'safe' },
    { id: 'drainage-001', name: 'Downtown Drainage', location: 'Downtown Drainage', lat: 40.7128, lng: -74.0060, level: 0.7, warning: 1.5, critical: 2.3, trend: 'stable', status: 'safe' },
    { id: 'lowpoint-001', name: 'Underpass North', location: 'Underpass North', lat: 40.7200, lng: -73.9950, level: 0.2, warning: 0.8, critical: 1.5, trend: 'stable', status: 'safe' }
  ];
  
  for (const p of floodPoints) {
    await pool.query(
      `INSERT INTO flood_monitoring (id, name, location, latitude, longitude, water_level, warning_level, critical_level, trend, status) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, 'active') 
       ON CONFLICT (id) DO NOTHING`,
      [p.id, p.name, p.location, p.lat, p.lng, p.level, p.warning, p.critical, p.trend, p.status]
    );
  }
  console.log(`  🌊 ${floodPoints.length} flood monitoring points created`);
  
  // Seed environmental alerts
  const envAlerts = [
    { id: 'env-2026-0428-001', type: 'air-quality', severity: 'warning', location: 'Industrial Park', lat: 40.7250, lng: -73.9850, msg: 'Elevated particulate levels detected', expires: new Date(Date.now() + 3600000) },
    { id: 'env-2026-0428-002', type: 'noise', severity: 'alert', location: 'Entertainment District', lat: 40.7110, lng: -74.0080, msg: 'Nighttime noise levels exceed limits', expires: new Date(Date.now() + 7200000) },
    { id: 'env-2026-0428-003', type: 'weather', severity: 'warning', location: 'City Wide', lat: 40.7128, lng: -74.0060, msg: 'Heavy rainfall expected Wednesday', expires: new Date(Date.now() + 86400000) }
  ];
  
  for (const a of envAlerts) {
    await pool.query(
      `INSERT INTO environmental_alerts (id, alert_type, severity, location, latitude, longitude, message, status, created_at, expires_at) 
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'active', NOW(), $10) 
       ON CONFLICT (id) DO NOTHING`,
      [a.id, a.type, a.severity, a.location, a.lat, a.lng, a.msg, a.expires]
    );
  }
  console.log(`  🚨 ${envAlerts.length} environmental alerts created`);
  
  // Seed environmental report
  await pool.query(
    `INSERT INTO environmental_reports (id, report_date, air_quality, noise, weather, environmental_score, trend, recommendations) 
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8) 
     ON CONFLICT (id) DO NOTHING`,
    ['env-report-001', new Date().toISOString().split('T')[0],
      JSON.stringify({ averageAqi: 57, maxAqi: 121, goodHours: 16, moderateHours: 7, unhealthyHours: 1 }),
      JSON.stringify({ averageLevel: 52, violations: 4, quietZonesCompliance: 92 }),
      JSON.stringify({ avgTemperature: 17.4, totalRainfall: 2.4, maxWind: 21 }),
      76, 'improving',
      ['Industrial emission controls operating within limits', 'Tree planting progress on track', 'Night noise monitoring increased']]
  );
  console.log(`  📊 1 environmental report created`);
  
  console.log('✅ Environment data seeding complete!');
}

initializeDatabase();
