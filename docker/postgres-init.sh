#!/bin/sh
set -eu
psql -v ON_ERROR_STOP=1 --username postgres --dbname univfolio --set=app_password="$DB_APP_PASSWORD" <<'SQL'
CREATE ROLE univfolio LOGIN PASSWORD :'app_password';
ALTER DATABASE univfolio OWNER TO univfolio;
GRANT USAGE, CREATE ON SCHEMA public TO univfolio;
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
SQL
