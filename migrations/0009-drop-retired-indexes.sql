-- Retired access paths: nothing in the current service queries deliveries by
-- destination hash or provider id. SQLite/D1 keeps paying their write cost otherwise.
DROP INDEX IF EXISTS deliveries_destination;
DROP INDEX IF EXISTS deliveries_provider;
