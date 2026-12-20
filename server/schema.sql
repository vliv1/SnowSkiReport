CREATE TABLE IF NOT EXISTS resort_reports (
  resort_key text PRIMARY KEY,
  checked_at timestamptz NOT NULL,
  report jsonb NOT NULL
);

-- First successful scheduled check per UTC hour. An unverified report has no counts.
CREATE TABLE IF NOT EXISTS resort_report_history (
  resort_key text NOT NULL,
  hour_at timestamptz NOT NULL,
  checked_at timestamptz NOT NULL,
  report jsonb NOT NULL,
  open_trails integer,
  total_trails integer,
  PRIMARY KEY (resort_key, hour_at),
  CHECK (hour_at = date_trunc('hour', checked_at, 'UTC')),
  CHECK ((open_trails IS NULL AND total_trails IS NULL) OR
         (open_trails IS NOT NULL AND total_trails IS NOT NULL AND
          total_trails > 0 AND open_trails BETWEEN 0 AND total_trails))
);

-- The model hour is the end of the preceding snowfall interval.
CREATE TABLE IF NOT EXISTS resort_weather_hourly (
  resort_key text NOT NULL,
  hour_at timestamptz NOT NULL,
  collected_at timestamptz NOT NULL DEFAULT now(),
  temperature_f real NOT NULL,
  wind_mph real NOT NULL CHECK (wind_mph >= 0),
  snow_cm real NOT NULL CHECK (snow_cm >= 0),
  PRIMARY KEY (resort_key, hour_at),
  CHECK (hour_at = date_trunc('hour', hour_at, 'UTC'))
);

-- One persistent Web Push identity shared by the web service and collector.
CREATE TABLE IF NOT EXISTS powder_identity (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  public_key text NOT NULL,
  private_key text NOT NULL
);

CREATE TABLE IF NOT EXISTS powder_devices (
  device text PRIMARY KEY,
  subscription jsonb NOT NULL,
  rules jsonb NOT NULL,
  zone text NOT NULL,
  notified jsonb NOT NULL DEFAULT '{}',
  updated_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz
);

-- Shared ski area directory. Personal bookmarks stay in the browser.
CREATE TABLE IF NOT EXISTS resorts (
  id text PRIMARY KEY CHECK (id ~ '^[a-z0-9]{1,40}$'),
  name text NOT NULL,
  region text NOT NULL,
  country text,
  lat double precision NOT NULL CHECK (lat BETWEEN -90 AND 90),
  lon double precision NOT NULL CHECK (lon BETWEEN -180 AND 180),
  elevation integer,
  priority integer,
  search_text text NOT NULL,
  sort_name text NOT NULL,
  source text NOT NULL,
  source_date date NOT NULL,
  active boolean NOT NULL DEFAULT true
);

-- The scheduled collector and web server run in separate processes.
CREATE TABLE IF NOT EXISTS storm_feed_cache (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  checked_at timestamptz NOT NULL,
  feed jsonb NOT NULL CHECK (jsonb_typeof(feed)='object')
);

-- A trip code grants access to a poll. Private ballot keys stay on the device.
CREATE TABLE IF NOT EXISTS trip_polls (
  code text PRIMARY KEY,
  title text NOT NULL,
  mountains jsonb NOT NULL,
  days jsonb NOT NULL,
  ballots jsonb NOT NULL DEFAULT '{}',
  expires_at timestamptz NOT NULL
);

ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS start_date text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS end_date text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS comments jsonb NOT NULL DEFAULT '[]';
-- SHA-256 of the creator's secret, so only the browser that made the poll can delete it.
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS owner text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS cancelled boolean NOT NULL DEFAULT false;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS organizer_name text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS lodging jsonb;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS organizer_password_hash text;

ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS recovery_email_hash text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS reset_hash text;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS reset_sent_at timestamptz;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS reset_attempts integer NOT NULL DEFAULT 0;
ALTER TABLE trip_polls ADD COLUMN IF NOT EXISTS access_version integer NOT NULL DEFAULT 0;
