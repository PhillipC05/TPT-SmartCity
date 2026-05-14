-- TPT SmartCity Data Retention & Partitioning Strategy
-- ============================================
-- This script implements automatic archiving, partitioning, and data retention policies
-- for time-series tables that grow unbounded.
-- ============================================

-- ============================================
-- PARTITIONING: Time-series tables
-- ============================================

-- Function to create monthly partitions for a given table
CREATE OR REPLACE FUNCTION create_monthly_partition(table_name TEXT, partition_column TEXT)
RETURNS VOID AS $$
DECLARE
  partition_name TEXT;
  start_date TEXT;
  end_date TEXT;
BEGIN
  partition_name := table_name || '_' || TO_CHAR(NOW(), 'YYYY_MM');
  start_date := DATE_TRUNC('month', NOW())::TEXT;
  end_date := (DATE_TRUNC('month', NOW()) + INTERVAL '1 month')::TEXT;
  
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS %I PARTITION OF %I FOR VALUES FROM (%L) TO (%L)',
    partition_name, table_name, start_date, end_date
  );
END;
$$ LANGUAGE plpgsql;

-- Make traffic_sensor_readings a partitioned table (by month)
ALTER TABLE traffic_sensor_readings RENAME TO traffic_sensor_readings_old;
CREATE TABLE traffic_sensor_readings (
    id SERIAL,
    sensor_id VARCHAR(50) REFERENCES traffic_sensors(id),
    vehicle_count INT DEFAULT 0,
    average_speed DECIMAL(5, 2),
    occupancy_percent DECIMAL(5, 2),
    timestamp TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

-- Create initial partitions for traffic_sensor_readings
CREATE TABLE traffic_sensor_readings_2026_01 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE traffic_sensor_readings_2026_02 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE traffic_sensor_readings_2026_03 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE traffic_sensor_readings_2026_04 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE traffic_sensor_readings_2026_05 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE traffic_sensor_readings_2026_06 PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE traffic_sensor_readings_future PARTITION OF traffic_sensor_readings
  FOR VALUES FROM ('2026-07-01') TO ('2027-01-01');

-- Migrate existing data if old table exists
INSERT INTO traffic_sensor_readings (id, sensor_id, vehicle_count, average_speed, occupancy_percent, timestamp)
  SELECT id, sensor_id, vehicle_count, average_speed, occupancy_percent, timestamp
  FROM traffic_sensor_readings_old
  ON CONFLICT DO NOTHING;

-- Make energy_consumption_readings a partitioned table (by month)
ALTER TABLE energy_consumption_readings RENAME TO energy_consumption_readings_old;
CREATE TABLE energy_consumption_readings (
    id SERIAL,
    meter_id VARCHAR(50) REFERENCES smart_meters(id),
    usage_kwh DECIMAL(10, 4) NOT NULL,
    voltage DECIMAL(6, 2),
    current_amps DECIMAL(6, 2),
    power_factor DECIMAL(4, 2),
    frequency_hz DECIMAL(5, 2) DEFAULT 60.00,
    demand_kw DECIMAL(8, 2),
    reading_type VARCHAR(20) DEFAULT 'actual',
    timestamp TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

-- Create initial partitions for energy_consumption_readings
CREATE TABLE energy_consumption_readings_2026_01 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE energy_consumption_readings_2026_02 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE energy_consumption_readings_2026_03 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE energy_consumption_readings_2026_04 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE energy_consumption_readings_2026_05 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE energy_consumption_readings_2026_06 PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE energy_consumption_readings_future PARTITION OF energy_consumption_readings
  FOR VALUES FROM ('2026-07-01') TO ('2027-01-01');

-- Migrate existing data if old table exists
INSERT INTO energy_consumption_readings (id, meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type, timestamp)
  SELECT id, meter_id, usage_kwh, voltage, current_amps, power_factor, frequency_hz, demand_kw, reading_type, timestamp
  FROM energy_consumption_readings_old
  ON CONFLICT DO NOTHING;

-- Make parking_occupancy_log a partitioned table (by month)
ALTER TABLE parking_occupancy_log RENAME TO parking_occupancy_log_old;
CREATE TABLE parking_occupancy_log (
    id SERIAL,
    space_id VARCHAR(50) REFERENCES parking_spaces(id),
    lot_id VARCHAR(50) REFERENCES parking_lots(id),
    status VARCHAR(20) NOT NULL,
    detected_at TIMESTAMP DEFAULT NOW(),
    vehicle_type VARCHAR(50),
    license_plate VARCHAR(20),
    PRIMARY KEY (id, detected_at)
) PARTITION BY RANGE (detected_at);

-- Create initial partitions for parking_occupancy_log
CREATE TABLE parking_occupancy_log_2026_01 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE parking_occupancy_log_2026_02 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE parking_occupancy_log_2026_03 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE parking_occupancy_log_2026_04 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE parking_occupancy_log_2026_05 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE parking_occupancy_log_2026_06 PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE parking_occupancy_log_future PARTITION OF parking_occupancy_log
  FOR VALUES FROM ('2026-07-01') TO ('2027-01-01');

-- Migrate existing data if old table exists
INSERT INTO parking_occupancy_log (id, space_id, lot_id, status, detected_at, vehicle_type, license_plate)
  SELECT id, space_id, lot_id, status, detected_at, vehicle_type, license_plate
  FROM parking_occupancy_log_old
  ON CONFLICT DO NOTHING;

-- Make air_quality_readings a partitioned table (by month)
ALTER TABLE air_quality_readings RENAME TO air_quality_readings_old;
CREATE TABLE air_quality_readings (
    id SERIAL,
    sensor_id VARCHAR(50) REFERENCES air_quality_sensors(id),
    pm25 DECIMAL(6, 2),
    pm10 DECIMAL(6, 2),
    o3 DECIMAL(6, 2),
    no2 DECIMAL(6, 2),
    so2 DECIMAL(6, 2),
    co DECIMAL(6, 2),
    aqi INT,
    status VARCHAR(20),
    timestamp TIMESTAMP DEFAULT NOW(),
    PRIMARY KEY (id, timestamp)
) PARTITION BY RANGE (timestamp);

CREATE TABLE air_quality_readings_2026_01 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-01-01') TO ('2026-02-01');
CREATE TABLE air_quality_readings_2026_02 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-02-01') TO ('2026-03-01');
CREATE TABLE air_quality_readings_2026_03 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-03-01') TO ('2026-04-01');
CREATE TABLE air_quality_readings_2026_04 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-04-01') TO ('2026-05-01');
CREATE TABLE air_quality_readings_2026_05 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-05-01') TO ('2026-06-01');
CREATE TABLE air_quality_readings_2026_06 PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-06-01') TO ('2026-07-01');
CREATE TABLE air_quality_readings_future PARTITION OF air_quality_readings
  FOR VALUES FROM ('2026-07-01') TO ('2027-01-01');

INSERT INTO air_quality_readings (id, sensor_id, pm25, pm10, o3, no2, so2, co, aqi, status, timestamp)
  SELECT id, sensor_id, pm25, pm10, o3, no2, so2, co, aqi, status, timestamp
  FROM air_quality_readings_old
  ON CONFLICT DO NOTHING;

-- ============================================
-- AUTO-ARCHIVING FUNCTION
-- ============================================

-- Function to automatically create next month's partition
CREATE OR REPLACE FUNCTION auto_create_next_partition()
RETURNS VOID AS $$
DECLARE
  next_month_start TEXT;
  next_month_end TEXT;
  partition_suffix TEXT;
BEGIN
  next_month_start := (DATE_TRUNC('month', NOW()) + INTERVAL '1 month')::TEXT;
  next_month_end := (DATE_TRUNC('month', NOW()) + INTERVAL '2 months')::TEXT;
  partition_suffix := TO_CHAR((DATE_TRUNC('month', NOW()) + INTERVAL '1 month'), 'YYYY_MM');

  -- Create partitions for all time-series tables
  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS traffic_sensor_readings_%s PARTITION OF traffic_sensor_readings FOR VALUES FROM (%L) TO (%L)',
    partition_suffix, next_month_start, next_month_end
  );

  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS energy_consumption_readings_%s PARTITION OF energy_consumption_readings FOR VALUES FROM (%L) TO (%L)',
    partition_suffix, next_month_start, next_month_end
  );

  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS parking_occupancy_log_%s PARTITION OF parking_occupancy_log FOR VALUES FROM (%L) TO (%L)',
    partition_suffix, next_month_start, next_month_end
  );

  EXECUTE format(
    'CREATE TABLE IF NOT EXISTS air_quality_readings_%s PARTITION OF air_quality_readings FOR VALUES FROM (%L) TO (%L)',
    partition_suffix, next_month_start, next_month_end
  );
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- DATA RETENTION / PURGE POLICY
-- ============================================

-- Function to drop partitions older than retention period
CREATE OR REPLACE FUNCTION purge_old_partitions(retention_months INT DEFAULT 6)
RETURNS INT AS $$
DECLARE
  cutoff_date TEXT;
  partition_name TEXT;
  tables TEXT[] := ARRAY[
    'traffic_sensor_readings',
    'energy_consumption_readings',
    'parking_occupancy_log',
    'air_quality_readings'
  ];
  table_name TEXT;
  dropped_count INT := 0;
BEGIN
  cutoff_date := (DATE_TRUNC('month', NOW()) - (retention_months || ' months')::INTERVAL)::TEXT;
  
  FOREACH table_name IN ARRAY tables
  LOOP
    FOR partition_name IN
      SELECT inhrelid::regclass::text
      FROM pg_inherits
      WHERE inhparent::regclass::text = table_name
        AND inhrelid::regclass::text LIKE table_name || '_%'
        AND split_part(inhrelid::regclass::text, '_', 4) < cutoff_date
    LOOP
      EXECUTE format('DROP TABLE IF EXISTS %I', partition_name);
      dropped_count := dropped_count + 1;
      RAISE NOTICE 'Dropped old partition: %', partition_name;
    END LOOP;
  END LOOP;

  RETURN dropped_count;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- SCHEDULED JOB (PostgreSQL pg_cron or application-level)
-- ============================================

-- Create a function that can be called by an application scheduler (e.g., node-cron)
-- to run monthly partition management
CREATE OR REPLACE FUNCTION run_partition_maintenance(retention_months INT DEFAULT 6)
RETURNS TEXT AS $$
DECLARE
  partitions_created INT := 0;
  partitions_dropped INT := 0;
  result TEXT;
BEGIN
  -- Create next month's partition
  PERFORM auto_create_next_partition();
  partitions_created := 1;

  -- Purge old partitions
  SELECT purge_old_partitions(retention_months) INTO partitions_dropped;

  result := format('Partition maintenance complete: created %s, dropped %s', partitions_created, partitions_dropped);
  RAISE NOTICE '%', result;
  RETURN result;
END;
$$ LANGUAGE plpgsql;

-- ============================================
-- INDEXES ON PARTITIONED TABLES
-- ============================================

CREATE INDEX IF NOT EXISTS idx_traffic_sensor_readings_sensor_time ON traffic_sensor_readings(sensor_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_energy_consumption_readings_meter_time ON energy_consumption_readings(meter_id, timestamp);
CREATE INDEX IF NOT EXISTS idx_parking_occupancy_log_lot_time ON parking_occupancy_log(lot_id, detected_at);
CREATE INDEX IF NOT EXISTS idx_air_quality_readings_sensor_time ON air_quality_readings(sensor_id, timestamp);

-- Drop old tables after migration
DROP TABLE IF EXISTS traffic_sensor_readings_old;
DROP TABLE IF EXISTS energy_consumption_readings_old;
DROP TABLE IF EXISTS parking_occupancy_log_old;
DROP TABLE IF EXISTS air_quality_readings_old;