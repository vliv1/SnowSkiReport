CREATE TABLE IF NOT EXISTS resort_reports (
  resort_key text PRIMARY KEY,
  checked_at timestamptz NOT NULL,
  report jsonb NOT NULL
);
