#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname univfolio --set=app_password="$DB_APP_PASSWORD" --set=studio_password="$POSTGRES_PASSWORD" <<'SQL'
CREATE ROLE univfolio LOGIN PASSWORD :'app_password';
CREATE ROLE studio_readonly LOGIN PASSWORD :'studio_password';
GRANT pg_read_all_data TO studio_readonly;
ALTER ROLE studio_readonly SET default_transaction_read_only = on;
ALTER DATABASE univfolio OWNER TO univfolio;
GRANT USAGE, CREATE ON SCHEMA public TO univfolio;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SQL
