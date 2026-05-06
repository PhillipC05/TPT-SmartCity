-- TPT Smart City Database Schema
-- Traffic Control, Public Transit, and Parking Management Systems

-- ============================================
-- USERS & AUTHENTICATION
-- ============================================

-- Users table for authentication
CREATE TABLE IF NOT EXISTS users (
    id VARCHAR(50) PRIMARY KEY,
    email VARCHAR(255) UNIQUE NOT NULL,
    name VARCHAR(255) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role VARCHAR(50) DEFAULT 'citizen',
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

-- ============================================
-- TRAFFIC CONTROL SYSTEM
-- ============================================

-- Intersections table
CREATE TABLE IF NOT EXISTS intersections (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    zone VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Traffic lights table
CREATE TABLE IF NOT EXISTS traffic_lights (
    id VARCHAR(50) PRIMARY KEY,
    intersection_id VARCHAR(50) REFERENCES intersections(id),
    direction VARCHAR(50) NOT NULL, -- north, south, east, west, pedestrian
    current_state VARCHAR(20) NOT NULL DEFAULT 'red', -- red, yellow, green, flashing
    timer_seconds INT DEFAULT 30,
    is_override BOOLEAN DEFAULT FALSE,
    override_state VARCHAR(20),
    override_by VARCHAR(100),
    override_reason TEXT,
    last_changed TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Traffic light state history (for analytics)
CREATE TABLE IF NOT EXISTS traffic_light_history (
    id SERIAL PRIMARY KEY,
    light_id VARCHAR(50) REFERENCES traffic_lights(id),
    state VARCHAR(20) NOT NULL,
    duration_seconds INT,
    changed_at TIMESTAMP DEFAULT NOW()
);

-- Traffic sensors table
CREATE TABLE IF NOT EXISTS traffic_sensors (
    id VARCHAR(50) PRIMARY KEY,
    intersection_id VARCHAR(50) REFERENCES intersections(id),
    type VARCHAR(50) NOT NULL, -- vehicle, pedestrian, bicycle
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    lane VARCHAR(50),
    status VARCHAR(20) DEFAULT 'active', -- active, maintenance, offline
    installed_date TIMESTAMP DEFAULT NOW(),
    last_reading TIMESTAMP
);

-- Traffic sensor readings table
CREATE TABLE IF NOT EXISTS traffic_sensor_readings (
    id SERIAL PRIMARY KEY,
    sensor_id VARCHAR(50) REFERENCES traffic_sensors(id),
    vehicle_count INT DEFAULT 0,
    average_speed DECIMAL(5, 2),
    occupancy_percent DECIMAL(5, 2),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Traffic flow analytics table
CREATE TABLE IF NOT EXISTS traffic_flow (
    id SERIAL PRIMARY KEY,
    intersection_id VARCHAR(50) REFERENCES intersections(id),
    direction VARCHAR(50),
    vehicle_count INT DEFAULT 0,
    average_speed DECIMAL(5, 2),
    congestion_level VARCHAR(20), -- light, moderate, heavy, critical
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Traffic incidents table
CREATE TABLE IF NOT EXISTS traffic_incidents (
    id VARCHAR(50) PRIMARY KEY,
    type VARCHAR(50) NOT NULL, -- accident, congestion, road_closure, construction
    intersection_id VARCHAR(50) REFERENCES intersections(id),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    description TEXT,
    severity VARCHAR(20) NOT NULL, -- low, medium, high, critical
    status VARCHAR(20) DEFAULT 'active', -- active, resolved, archived
    reporter VARCHAR(100),
    vehicles_affected INT DEFAULT 0,
    reported_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP
);

-- ============================================
-- PUBLIC TRANSPORTATION SYSTEM
-- ============================================

-- Transit routes table
CREATE TABLE IF NOT EXISTS transit_routes (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    route_number VARCHAR(20) NOT NULL,
    color VARCHAR(20),
    type VARCHAR(50) NOT NULL, -- bus, tram, subway, express
    start_stop_id VARCHAR(50),
    end_stop_id VARCHAR(50),
    total_distance_km DECIMAL(6, 2),
    average_duration_minutes INT,
    fare DECIMAL(5, 2),
    status VARCHAR(20) DEFAULT 'active', -- active, suspended, seasonal
    schedule_type VARCHAR(20) DEFAULT 'weekday', -- weekday, weekend, holiday, 24h
    created_at TIMESTAMP DEFAULT NOW()
);

-- Transit stops table
CREATE TABLE IF NOT EXISTS transit_stops (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    zone VARCHAR(100),
    facilities JSONB DEFAULT '{}', -- shelter, bench, wheelchair, lighting, etc.
    is_accessible BOOLEAN DEFAULT FALSE,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Route stops junction table (for route sequences)
CREATE TABLE IF NOT EXISTS route_stops (
    id SERIAL PRIMARY KEY,
    route_id VARCHAR(50) REFERENCES transit_routes(id),
    stop_id VARCHAR(50) REFERENCES transit_stops(id),
    sequence_order INT NOT NULL,
    distance_from_start DECIMAL(6, 2),
    estimated_arrival_offset INT, -- minutes from route start
    UNIQUE(route_id, stop_id, sequence_order)
);

-- Transit schedules table
CREATE TABLE IF NOT EXISTS transit_schedules (
    id SERIAL PRIMARY KEY,
    route_id VARCHAR(50) REFERENCES transit_routes(id),
    stop_id VARCHAR(50) REFERENCES transit_stops(id),
    day_type VARCHAR(20) NOT NULL, -- weekday, saturday, sunday, holiday
    arrival_time TIME NOT NULL,
    departure_time TIME,
    is_express BOOLEAN DEFAULT FALSE
);

-- Transit vehicles table
CREATE TABLE IF NOT EXISTS transit_vehicles (
    id VARCHAR(50) PRIMARY KEY,
    route_id VARCHAR(50) REFERENCES transit_routes(id),
    vehicle_type VARCHAR(50) NOT NULL, -- bus, tram, electric_bus
    capacity INT NOT NULL DEFAULT 50,
    license_plate VARCHAR(20),
    status VARCHAR(20) DEFAULT 'in_service', -- in_service, maintenance, out_of_service
    last_latitude DECIMAL(10, 8),
    last_longitude DECIMAL(11, 8),
    current_speed DECIMAL(5, 2),
    heading DECIMAL(5, 2),
    next_stop_id VARCHAR(50) REFERENCES transit_stops(id),
    eta_next_stop INT, -- minutes
    passenger_count INT DEFAULT 0,
    last_updated TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Vehicle position history (for tracking)
CREATE TABLE IF NOT EXISTS vehicle_position_history (
    id SERIAL PRIMARY KEY,
    vehicle_id VARCHAR(50) REFERENCES transit_vehicles(id),
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    speed DECIMAL(5, 2),
    heading DECIMAL(5, 2),
    passenger_count INT,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- ============================================
-- PARKING MANAGEMENT SYSTEM
-- ============================================

-- Parking lots table
CREATE TABLE IF NOT EXISTS parking_lots (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    address VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    zone VARCHAR(100),
    total_capacity INT NOT NULL DEFAULT 0,
    vehicle_types_allowed VARCHAR(100)[] DEFAULT ARRAY['car'], -- car, motorcycle, truck, bus, bicycle
    lot_type VARCHAR(50) DEFAULT 'surface', -- surface, garage, underground, lot
    status VARCHAR(20) DEFAULT 'open', -- open, full, closed, maintenance
    operating_hours JSONB DEFAULT '{"open": "00:00", "close": "23:59"}',
    payment_methods VARCHAR(50)[] DEFAULT ARRAY['cash', 'card', 'mobile'],
    created_at TIMESTAMP DEFAULT NOW()
);

-- Parking rates table (time-based pricing)
CREATE TABLE IF NOT EXISTS parking_rates (
    id SERIAL PRIMARY KEY,
    lot_id VARCHAR(50) REFERENCES parking_lots(id),
    rate_type VARCHAR(50) NOT NULL, -- hourly, daily, monthly, event
    start_time TIME,
    end_time TIME,
    day_type VARCHAR(20) DEFAULT 'all', -- weekday, weekend, all
    base_rate DECIMAL(6, 2) NOT NULL,
    incremental_rate DECIMAL(6, 2),
    max_daily_rate DECIMAL(6, 2),
    currency VARCHAR(3) DEFAULT 'USD',
    effective_from TIMESTAMP DEFAULT NOW(),
    effective_until TIMESTAMP
);

-- Parking spaces table (individual spots)
CREATE TABLE IF NOT EXISTS parking_spaces (
    id VARCHAR(50) PRIMARY KEY,
    lot_id VARCHAR(50) REFERENCES parking_lots(id),
    space_number VARCHAR(20) NOT NULL,
    space_type VARCHAR(50) DEFAULT 'standard', -- standard, handicapped, electric, motorcycle, compact, oversized
    level VARCHAR(20) DEFAULT '1', -- for multi-level garages
    status VARCHAR(20) DEFAULT 'available', -- available, occupied, reserved, maintenance, out_of_order
    sensor_id VARCHAR(50),
    last_status_change TIMESTAMP DEFAULT NOW(),
    UNIQUE(lot_id, space_number)
);

-- Parking occupancy log (real-time tracking)
CREATE TABLE IF NOT EXISTS parking_occupancy_log (
    id SERIAL PRIMARY KEY,
    space_id VARCHAR(50) REFERENCES parking_spaces(id),
    lot_id VARCHAR(50) REFERENCES parking_lots(id),
    status VARCHAR(20) NOT NULL, -- occupied, vacated
    detected_at TIMESTAMP DEFAULT NOW(),
    vehicle_type VARCHAR(50),
    license_plate VARCHAR(20)
);

-- Parking reservations table
CREATE TABLE IF NOT EXISTS parking_reservations (
    id VARCHAR(50) PRIMARY KEY,
    lot_id VARCHAR(50) REFERENCES parking_lots(id),
    space_id VARCHAR(50) REFERENCES parking_spaces(id),
    vehicle_license_plate VARCHAR(20),
    driver_name VARCHAR(255),
    driver_phone VARCHAR(50),
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP NOT NULL,
    actual_entry TIMESTAMP,
    actual_exit TIMESTAMP,
    status VARCHAR(20) DEFAULT 'confirmed', -- confirmed, checked_in, checked_out, cancelled, expired, no_show
    payment_status VARCHAR(20) DEFAULT 'pending', -- pending, paid, refunded, failed
    total_amount DECIMAL(8, 2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_traffic_lights_intersection ON traffic_lights(intersection_id);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_sensor ON traffic_sensor_readings(sensor_id);
CREATE INDEX IF NOT EXISTS idx_sensor_readings_time ON traffic_sensor_readings(timestamp);
CREATE INDEX IF NOT EXISTS idx_traffic_flow_time ON traffic_flow(timestamp);
CREATE INDEX IF NOT EXISTS idx_incidents_status ON traffic_incidents(status);
CREATE INDEX IF NOT EXISTS idx_vehicles_route ON transit_vehicles(route_id);
CREATE INDEX IF NOT EXISTS idx_vehicles_location ON transit_vehicles(last_latitude, last_longitude);
CREATE INDEX IF NOT EXISTS idx_spaces_lot ON parking_spaces(lot_id);
CREATE INDEX IF NOT EXISTS idx_spaces_status ON parking_spaces(status);
CREATE INDEX IF NOT EXISTS idx_reservations_times ON parking_reservations(start_time, end_time);
CREATE INDEX IF NOT EXISTS idx_parking_rates_lot ON parking_rates(lot_id);

-- ============================================
-- ENERGY MONITORING SYSTEM
-- ============================================

-- Energy zones table
CREATE TABLE IF NOT EXISTS energy_zones (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    peak_demand_kw DECIMAL(10, 2) DEFAULT 0,
    average_usage_kw DECIMAL(10, 2) DEFAULT 0,
    total_meters INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active',
    created_at TIMESTAMP DEFAULT NOW()
);

-- Smart meters table
CREATE TABLE IF NOT EXISTS smart_meters (
    id VARCHAR(50) PRIMARY KEY,
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    meter_type VARCHAR(50) NOT NULL, -- residential, commercial, industrial
    location VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    status VARCHAR(20) DEFAULT 'active', -- active, inactive, maintenance, offline
    installation_date TIMESTAMP DEFAULT NOW(),
    last_reading TIMESTAMP,
    peak_capacity_kw DECIMAL(8, 2),
    current_reading_kwh DECIMAL(12, 2) DEFAULT 0,
    voltage_rating VARCHAR(20), -- 120V, 240V, 480V
    created_at TIMESTAMP DEFAULT NOW()
);

-- Energy consumption readings (time-series)
CREATE TABLE IF NOT EXISTS energy_consumption_readings (
    id SERIAL PRIMARY KEY,
    meter_id VARCHAR(50) REFERENCES smart_meters(id),
    usage_kwh DECIMAL(10, 4) NOT NULL,
    voltage DECIMAL(6, 2),
    current_amps DECIMAL(6, 2),
    power_factor DECIMAL(4, 2),
    frequency_hz DECIMAL(5, 2) DEFAULT 60.00,
    demand_kw DECIMAL(8, 2),
    reading_type VARCHAR(20) DEFAULT 'actual', -- actual, estimated, corrected
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Grid load monitoring
CREATE TABLE IF NOT EXISTS grid_load (
    id SERIAL PRIMARY KEY,
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    current_load_mw DECIMAL(8, 2) NOT NULL,
    capacity_mw DECIMAL(8, 2) NOT NULL,
    reserve_margin DECIMAL(5, 2),
    status VARCHAR(20) DEFAULT 'normal', -- normal, warning, critical, emergency
    frequency_hz DECIMAL(5, 2),
    voltage_level_kv DECIMAL(5, 2),
    substation_name VARCHAR(100),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Renewable energy sources
CREATE TABLE IF NOT EXISTS renewable_energy_sources (
    id VARCHAR(50) PRIMARY KEY,
    source_type VARCHAR(50) NOT NULL, -- solar, wind, hydro, geothermal, biomass
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    capacity_kw DECIMAL(10, 2) NOT NULL,
    current_output_kw DECIMAL(10, 2) DEFAULT 0,
    efficiency_percent DECIMAL(5, 2),
    weather_factor VARCHAR(20), -- excellent, good, fair, poor
    status VARCHAR(20) DEFAULT 'active', -- active, maintenance, offline
    grid_zone_id VARCHAR(50) REFERENCES energy_zones(id),
    installation_date TIMESTAMP DEFAULT NOW(),
    last_updated TIMESTAMP DEFAULT NOW()
);

-- Renewable output history
CREATE TABLE IF NOT EXISTS renewable_output_history (
    id SERIAL PRIMARY KEY,
    source_id VARCHAR(50) REFERENCES renewable_energy_sources(id),
    output_kw DECIMAL(10, 2) NOT NULL,
    efficiency_percent DECIMAL(5, 2),
    weather_conditions VARCHAR(50),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Demand response events
CREATE TABLE IF NOT EXISTS demand_response_events (
    id VARCHAR(50) PRIMARY KEY,
    event_type VARCHAR(50) NOT NULL, -- peak_shaving, frequency_regulation, emergency_curtailment, economic
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    status VARCHAR(20) DEFAULT 'scheduled', -- scheduled, active, completed, cancelled
    start_time TIMESTAMP NOT NULL,
    end_time TIMESTAMP,
    target_reduction_mw DECIMAL(6, 2),
    actual_reduction_mw DECIMAL(6, 2),
    participating_meters INT DEFAULT 0,
    incentive_rate DECIMAL(6, 4),
    description TEXT,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Demand response participants
CREATE TABLE IF NOT EXISTS demand_response_participants (
    id SERIAL PRIMARY KEY,
    event_id VARCHAR(50) REFERENCES demand_response_events(id),
    meter_id VARCHAR(50) REFERENCES smart_meters(id),
    baseline_kwh DECIMAL(10, 4),
    actual_kwh DECIMAL(10, 4),
    reduction_kwh DECIMAL(10, 4),
    incentive_amount DECIMAL(8, 2),
    status VARCHAR(20) DEFAULT 'enrolled', -- enrolled, opted_out, completed
    UNIQUE(event_id, meter_id)
);

-- Carbon footprint tracking
CREATE TABLE IF NOT EXISTS carbon_footprint (
    id SERIAL PRIMARY KEY,
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    intensity_gco2_per_kwh DECIMAL(8, 2),
    total_generation_mwh DECIMAL(10, 2),
    total_emissions_kgco2 DECIMAL(12, 2),
    renewable_percentage DECIMAL(5, 2),
    fossil_percentage DECIMAL(5, 2),
    nuclear_percentage DECIMAL(5, 2),
    target_intensity DECIMAL(8, 2),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Load forecasts
CREATE TABLE IF NOT EXISTS load_forecasts (
    id SERIAL PRIMARY KEY,
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    forecast_hour TIMESTAMP NOT NULL,
    predicted_load_mw DECIMAL(8, 2) NOT NULL,
    confidence_percent DECIMAL(5, 2),
    weather_adjustment_factor DECIMAL(4, 2),
    generated_at TIMESTAMP DEFAULT NOW(),
    model_version VARCHAR(20)
);

-- Energy alerts and notifications
CREATE TABLE IF NOT EXISTS energy_alerts (
    id VARCHAR(50) PRIMARY KEY,
    alert_type VARCHAR(50) NOT NULL, -- peak_demand, grid_overload, outage, renewable_drop, carbon_threshold
    severity VARCHAR(20) NOT NULL, -- low, medium, high, critical
    zone_id VARCHAR(50) REFERENCES energy_zones(id),
    meter_id VARCHAR(50) REFERENCES smart_meters(id),
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'active', -- active, acknowledged, resolved
    acknowledged_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP
);

-- Create indexes for energy tables
CREATE INDEX IF NOT EXISTS idx_meters_zone ON smart_meters(zone_id);
CREATE INDEX IF NOT EXISTS idx_meters_type ON smart_meters(meter_type);
CREATE INDEX IF NOT EXISTS idx_meters_status ON smart_meters(status);
CREATE INDEX IF NOT EXISTS idx_readings_meter ON energy_consumption_readings(meter_id);
CREATE INDEX IF NOT EXISTS idx_readings_time ON energy_consumption_readings(timestamp);
CREATE INDEX IF NOT EXISTS idx_grid_load_time ON grid_load(timestamp);
CREATE INDEX IF NOT EXISTS idx_grid_load_zone ON grid_load(zone_id);
CREATE INDEX IF NOT EXISTS idx_renewable_type ON renewable_energy_sources(source_type);
CREATE INDEX IF NOT EXISTS idx_renewable_zone ON renewable_energy_sources(grid_zone_id);
CREATE INDEX IF NOT EXISTS idx_renewable_history_source ON renewable_output_history(source_id);
CREATE INDEX IF NOT EXISTS idx_renewable_history_time ON renewable_output_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_demand_events_status ON demand_response_events(status);
CREATE INDEX IF NOT EXISTS idx_demand_events_time ON demand_response_events(start_time);
CREATE INDEX IF NOT EXISTS idx_carbon_time ON carbon_footprint(timestamp);
CREATE INDEX IF NOT EXISTS idx_carbon_zone ON carbon_footprint(zone_id);
CREATE INDEX IF NOT EXISTS idx_forecasts_zone ON load_forecasts(zone_id);
CREATE INDEX IF NOT EXISTS idx_forecasts_hour ON load_forecasts(forecast_hour);
CREATE INDEX IF NOT EXISTS idx_energy_alerts_status ON energy_alerts(status);
CREATE INDEX IF NOT EXISTS idx_energy_alerts_type ON energy_alerts(alert_type);

-- ============================================
-- ENVIRONMENT MONITORING SYSTEM
-- ============================================

-- Air quality sensors table
CREATE TABLE IF NOT EXISTS air_quality_sensors (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    zone VARCHAR(100),
    pm25 DECIMAL(6, 2) DEFAULT 0,
    pm10 DECIMAL(6, 2) DEFAULT 0,
    o3 DECIMAL(6, 2) DEFAULT 0,
    no2 DECIMAL(6, 2) DEFAULT 0,
    so2 DECIMAL(6, 2) DEFAULT 0,
    co DECIMAL(6, 2) DEFAULT 0,
    aqi INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active', -- active, maintenance, offline
    last_reading TIMESTAMP,
    installed_date TIMESTAMP DEFAULT NOW()
);

-- Air quality readings history
CREATE TABLE IF NOT EXISTS air_quality_readings (
    id SERIAL PRIMARY KEY,
    sensor_id VARCHAR(50) REFERENCES air_quality_sensors(id),
    pm25 DECIMAL(6, 2),
    pm10 DECIMAL(6, 2),
    o3 DECIMAL(6, 2),
    no2 DECIMAL(6, 2),
    so2 DECIMAL(6, 2),
    co DECIMAL(6, 2),
    aqi INT,
    status VARCHAR(20), -- excellent, good, moderate, unhealthy-sensitive, unhealthy, very-unhealthy, hazardous
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Noise pollution sensors table
CREATE TABLE IF NOT EXISTS noise_sensors (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    zone VARCHAR(100),
    current_db DECIMAL(5, 1) DEFAULT 0,
    max_db DECIMAL(5, 1) DEFAULT 0,
    min_db DECIMAL(5, 1) DEFAULT 0,
    avg_db DECIMAL(5, 1) DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active', -- normal, elevated, excessive
    last_reading TIMESTAMP,
    installed_date TIMESTAMP DEFAULT NOW()
);

-- Noise level history
CREATE TABLE IF NOT EXISTS noise_readings (
    id SERIAL PRIMARY KEY,
    sensor_id VARCHAR(50) REFERENCES noise_sensors(id),
    db_level DECIMAL(5, 1) NOT NULL,
    status VARCHAR(20),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Weather stations table
CREATE TABLE IF NOT EXISTS weather_stations (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    elevation DECIMAL(6, 2),
    temperature DECIMAL(5, 2),
    feels_like DECIMAL(5, 2),
    humidity DECIMAL(5, 2),
    pressure DECIMAL(7, 2),
    wind_speed DECIMAL(5, 2),
    wind_direction VARCHAR(10),
    wind_gust DECIMAL(5, 2),
    precipitation DECIMAL(5, 2),
    cloud_cover INT,
    uv_index INT DEFAULT 0,
    visibility DECIMAL(5, 2),
    status VARCHAR(20) DEFAULT 'active',
    last_update TIMESTAMP,
    installed_date TIMESTAMP DEFAULT NOW()
);

-- Weather history
CREATE TABLE IF NOT EXISTS weather_history (
    id SERIAL PRIMARY KEY,
    station_id VARCHAR(50) REFERENCES weather_stations(id),
    temperature DECIMAL(5, 2),
    humidity DECIMAL(5, 2),
    pressure DECIMAL(7, 2),
    wind_speed DECIMAL(5, 2),
    precipitation DECIMAL(5, 2),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Weather forecast table
CREATE TABLE IF NOT EXISTS weather_forecast (
    id SERIAL PRIMARY KEY,
    station_id VARCHAR(50) REFERENCES weather_stations(id),
    forecast_date DATE NOT NULL,
    high_temp DECIMAL(5, 2),
    low_temp DECIMAL(5, 2),
    condition VARCHAR(50),
    rain_chance INT,
    humidity_min DECIMAL(5, 2),
    humidity_max DECIMAL(5, 2),
    wind_speed DECIMAL(5, 2),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Flood monitoring points table
CREATE TABLE IF NOT EXISTS flood_monitoring (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8) NOT NULL,
    longitude DECIMAL(11, 8) NOT NULL,
    water_level DECIMAL(5, 2) DEFAULT 0,
    warning_level DECIMAL(5, 2) NOT NULL,
    critical_level DECIMAL(5, 2) NOT NULL,
    trend VARCHAR(20) DEFAULT 'stable', -- stable, rising, falling
    status VARCHAR(20) DEFAULT 'safe', -- safe, warning, critical
    last_reading TIMESTAMP,
    installed_date TIMESTAMP DEFAULT NOW()
);

-- Water level history
CREATE TABLE IF NOT EXISTS flood_level_history (
    id SERIAL PRIMARY KEY,
    point_id VARCHAR(50) REFERENCES flood_monitoring(id),
    water_level DECIMAL(5, 2) NOT NULL,
    status VARCHAR(20),
    trend VARCHAR(20),
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Environmental reports table
CREATE TABLE IF NOT EXISTS environmental_reports (
    id VARCHAR(50) PRIMARY KEY,
    report_date DATE NOT NULL,
    air_quality JSONB,
    noise JSONB,
    weather JSONB,
    environmental_score INT,
    trend VARCHAR(20),
    recommendations TEXT[],
    generated_at TIMESTAMP DEFAULT NOW()
);

-- Environmental alerts table
CREATE TABLE IF NOT EXISTS environmental_alerts (
    id VARCHAR(50) PRIMARY KEY,
    alert_type VARCHAR(50) NOT NULL, -- air-quality, noise, weather, flood, temperature
    severity VARCHAR(20) NOT NULL, -- low, medium, warning, alert, critical
    location VARCHAR(255),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    message TEXT NOT NULL,
    status VARCHAR(20) DEFAULT 'active', -- active, acknowledged, resolved
    acknowledged_by VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW(),
    expires_at TIMESTAMP,
    resolved_at TIMESTAMP
);

-- Create indexes for environment tables
CREATE INDEX IF NOT EXISTS idx_air_sensors_zone ON air_quality_sensors(zone);
CREATE INDEX IF NOT EXISTS idx_air_sensors_status ON air_quality_sensors(status);
CREATE INDEX IF NOT EXISTS idx_air_readings_sensor ON air_quality_readings(sensor_id);
CREATE INDEX IF NOT EXISTS idx_air_readings_time ON air_quality_readings(timestamp);
CREATE INDEX IF NOT EXISTS idx_noise_sensors_zone ON noise_sensors(zone);
CREATE INDEX IF NOT EXISTS idx_noise_sensors_status ON noise_sensors(status);
CREATE INDEX IF NOT EXISTS idx_noise_readings_sensor ON noise_readings(sensor_id);
CREATE INDEX IF NOT EXISTS idx_noise_readings_time ON noise_readings(timestamp);
CREATE INDEX IF NOT EXISTS idx_weather_stations_location ON weather_stations(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_weather_history_station ON weather_history(station_id);
CREATE INDEX IF NOT EXISTS idx_weather_history_time ON weather_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_flood_monitoring_location ON flood_monitoring(latitude, longitude);
CREATE INDEX IF NOT EXISTS idx_flood_monitoring_status ON flood_monitoring(status);
CREATE INDEX IF NOT EXISTS idx_flood_history_point ON flood_level_history(point_id);
CREATE INDEX IF NOT EXISTS idx_flood_history_time ON flood_level_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_env_reports_date ON environmental_reports(report_date);
-- ============================================
-- PUBLIC SAFETY SYSTEM
-- ============================================

-- Safety dispatches table
CREATE TABLE IF NOT EXISTS safety_dispatches (
    id VARCHAR(50) PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    location VARCHAR(255),
    coordinates JSONB,
    description TEXT,
    status VARCHAR(20) DEFAULT 'received',
    priority VARCHAR(20) DEFAULT 'medium',
    units JSONB DEFAULT '[]',
    reported_at TIMESTAMP DEFAULT NOW(),
    eta INT DEFAULT 0,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Safety incidents table
CREATE TABLE IF NOT EXISTS safety_incidents (
    id VARCHAR(50) PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    severity VARCHAR(20) NOT NULL,
    location VARCHAR(255),
    status VARCHAR(20) DEFAULT 'active',
    responders INT DEFAULT 0,
    affected_area INT DEFAULT 0,
    evacuations INT DEFAULT 0,
    timeline JSONB DEFAULT '[]',
    reported_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP
);

-- Evacuation routes table
CREATE TABLE IF NOT EXISTS evacuation_routes (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    origin VARCHAR(255),
    destination VARCHAR(255),
    distance DECIMAL(6, 2),
    estimated_time INT,
    capacity INT,
    waypoints JSONB,
    current_status VARCHAR(20) DEFAULT 'clear',
    blocked_segments TEXT[],
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Public warnings table
CREATE TABLE IF NOT EXISTS public_warnings (
    id VARCHAR(50) PRIMARY KEY,
    level VARCHAR(20) NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    area TEXT[],
    effective_from TIMESTAMP NOT NULL,
    expires_at TIMESTAMP,
    status VARCHAR(20) DEFAULT 'active',
    channels TEXT[] DEFAULT ARRAY['sms','app_push','digital_screens']
);

-- Assembly points table
CREATE TABLE IF NOT EXISTS assembly_points (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    coordinates JSONB NOT NULL,
    capacity INT NOT NULL,
    current_occupancy INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'open',
    facilities TEXT[],
    last_updated TIMESTAMP DEFAULT NOW()
);

-- Indexes for safety tables
CREATE INDEX IF NOT EXISTS idx_safety_dispatches_status ON safety_dispatches(status);
CREATE INDEX IF NOT EXISTS idx_safety_dispatches_reported ON safety_dispatches(reported_at);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_status ON safety_incidents(status);
CREATE INDEX IF NOT EXISTS idx_safety_incidents_severity ON safety_incidents(severity);
CREATE INDEX IF NOT EXISTS idx_evac_routes_status ON evacuation_routes(current_status);
CREATE INDEX IF NOT EXISTS idx_warnings_status ON public_warnings(status);
CREATE INDEX IF NOT EXISTS idx_warnings_level ON public_warnings(level);
CREATE INDEX IF NOT EXISTS idx_assembly_status ON assembly_points(status);

-- ============================================
-- WATER & UTILITY MANAGEMENT SYSTEM
-- ============================================

-- Water sensors table
CREATE TABLE IF NOT EXISTS water_sensors (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    location VARCHAR(255) NOT NULL,
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    pressure DECIMAL(5, 2),
    flow_rate DECIMAL(10, 2),
    quality_index DECIMAL(5, 2),
    status VARCHAR(20) DEFAULT 'active',
    last_reading TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Water sensor readings history
CREATE TABLE IF NOT EXISTS water_sensor_readings (
    id SERIAL PRIMARY KEY,
    sensor_id VARCHAR(50) REFERENCES water_sensors(id),
    pressure DECIMAL(5, 2),
    flow_rate DECIMAL(10, 2),
    quality_index DECIMAL(5, 2),
    leak_detected BOOLEAN DEFAULT FALSE,
    timestamp TIMESTAMP DEFAULT NOW()
);

-- Water outages table
CREATE TABLE IF NOT EXISTS water_outages (
    id VARCHAR(50) PRIMARY KEY,
    type VARCHAR(50) NOT NULL,
    location VARCHAR(255),
    affected INT DEFAULT 0,
    status VARCHAR(20) DEFAULT 'active',
    estimated_repair VARCHAR(50),
    reported_at TIMESTAMP DEFAULT NOW(),
    resolved_at TIMESTAMP
);

-- Waste collection routes table
CREATE TABLE IF NOT EXISTS waste_routes (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(20) DEFAULT 'scheduled',
    bins_collected INT DEFAULT 0,
    next_zone VARCHAR(255),
    scheduled_date DATE,
    completed_at TIMESTAMP
);

-- Street lights table
CREATE TABLE IF NOT EXISTS street_lights (
    id VARCHAR(50) PRIMARY KEY,
    zone VARCHAR(100),
    status VARCHAR(20) DEFAULT 'on',
    brightness INT DEFAULT 100,
    power_usage_w DECIMAL(6, 2),
    last_dimming TIMESTAMP,
    created_at TIMESTAMP DEFAULT NOW()
);

-- Utility billing summary (aggregated)
CREATE TABLE IF NOT EXISTS utility_billing (
    id SERIAL PRIMARY KEY,
    period_start DATE,
    period_end DATE,
    total_accounts INT,
    pending_invoices INT,
    monthly_revenue DECIMAL(12, 2),
    payment_rate DECIMAL(5, 2),
    due_date DATE,
    updated_at TIMESTAMP DEFAULT NOW()
);

-- Maintenance tasks table
CREATE TABLE IF NOT EXISTS maintenance_tasks (
    id VARCHAR(50) PRIMARY KEY,
    asset VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL,
    due TIMESTAMP,
    priority VARCHAR(20) DEFAULT 'low',
    status VARCHAR(20) DEFAULT 'scheduled',
    assigned_to VARCHAR(100),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for water/utility tables
CREATE INDEX IF NOT EXISTS idx_water_sensors_status ON water_sensors(status);
CREATE INDEX IF NOT EXISTS idx_water_readings_time ON water_sensor_readings(timestamp);
CREATE INDEX IF NOT EXISTS idx_water_outages_status ON water_outages(status);
CREATE INDEX IF NOT EXISTS idx_waste_routes_status ON waste_routes(status);
CREATE INDEX IF NOT EXISTS idx_street_lights_status ON street_lights(status);
CREATE INDEX IF NOT EXISTS idx_maintenance_due ON maintenance_tasks(due);
-- Indexes for citizen portal tables
CREATE INDEX IF NOT EXISTS idx_service_requests_status ON citizen_service_requests(status);
CREATE INDEX IF NOT EXISTS idx_service_requests_type ON citizen_service_requests(type);
CREATE INDEX IF NOT EXISTS idx_service_requests_submitted ON citizen_service_requests(submitted);
CREATE INDEX IF NOT EXISTS idx_announcements_status ON citizen_announcements(status);
CREATE INDEX IF NOT EXISTS idx_announcements_priority ON citizen_announcements(priority);
CREATE INDEX IF NOT EXISTS idx_feedback_category ON citizen_feedback(category);
CREATE INDEX IF NOT EXISTS idx_status_updates_time ON citizen_status_updates(time);
-- ============================================
-- DIGITAL TWIN SYSTEM
-- ============================================

-- Buildings table (3D state storage)
CREATE TABLE IF NOT EXISTS digital_twin_buildings (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- residential, commercial, industrial, public, infrastructure
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    geometry JSONB NOT NULL, -- 3D model data (positions, vertices, etc.)
    state JSONB DEFAULT '{}', -- occupancy, energy_use, occupancy, systems_status
    height DECIMAL(6, 2),
    floors INT,
    status VARCHAR(20) DEFAULT 'active',
    last_updated TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Infrastructure elements (roads, bridges, utilities)
CREATE TABLE IF NOT EXISTS digital_twin_infrastructure (
    id VARCHAR(50) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    type VARCHAR(50) NOT NULL, -- road, bridge, tunnel, rail, power_line, water_pipe
    geometry JSONB NOT NULL, -- GeoJSON or 3D coordinates
    state JSONB DEFAULT '{}', -- condition, traffic, load, maintenance_status
    category VARCHAR(50), -- transportation, utilities, communications
    status VARCHAR(20) DEFAULT 'operational',
    last_updated TIMESTAMP DEFAULT NOW(),
    created_at TIMESTAMP DEFAULT NOW()
);

-- Sensor synchronization (real-time 3D state)
CREATE TABLE IF NOT EXISTS digital_twin_sensor_sync (
    id VARCHAR(50) PRIMARY KEY,
    building_id VARCHAR(50) REFERENCES digital_twin_buildings(id),
    infrastructure_id VARCHAR(50) REFERENCES digital_twin_infrastructure(id),
    sensor_type VARCHAR(50) NOT NULL, -- occupancy, temperature, vibration, energy
    data JSONB NOT NULL, -- sensor readings
    coordinates JSONB,
    status VARCHAR(20) DEFAULT 'active',
    last_sync TIMESTAMP DEFAULT NOW(),
    sync_interval_seconds INT DEFAULT 5
);

-- Historical state playback
CREATE TABLE IF NOT EXISTS digital_twin_state_history (
    id SERIAL PRIMARY KEY,
    entity_type VARCHAR(50) NOT NULL, -- building, infrastructure, sensor
    entity_id VARCHAR(50) NOT NULL,
    state JSONB NOT NULL,
    timestamp TIMESTAMP DEFAULT NOW(),
    event_type VARCHAR(50), -- update, sync, incident, maintenance
    metadata JSONB DEFAULT '{}'
);

-- Indexes for digital twin
CREATE INDEX IF NOT EXISTS idx_dt_buildings_status ON digital_twin_buildings(status);
CREATE INDEX IF NOT EXISTS idx_dt_infra_status ON digital_twin_infrastructure(status);
CREATE INDEX IF NOT EXISTS idx_dt_sensor_sync_entity ON digital_twin_sensor_sync(building_id, infrastructure_id);
CREATE INDEX IF NOT EXISTS idx_dt_sensor_sync_last_sync ON digital_twin_sensor_sync(last_sync);
CREATE INDEX IF NOT EXISTS idx_dt_history_entity ON digital_twin_state_history(entity_id);
CREATE INDEX IF NOT EXISTS idx_dt_history_time ON digital_twin_state_history(timestamp);
CREATE INDEX IF NOT EXISTS idx_dt_history_type ON digital_twin_state_history(entity_type, event_type);

CREATE INDEX IF NOT EXISTS idx_env_alerts_status ON environmental_alerts(status);
CREATE INDEX IF NOT EXISTS idx_env_alerts_type ON environmental_alerts(alert_type);
CREATE INDEX IF NOT EXISTS idx_env_alerts_severity ON environmental_alerts(severity);
CREATE INDEX IF NOT EXISTS idx_env_alerts_created ON environmental_alerts(created_at);