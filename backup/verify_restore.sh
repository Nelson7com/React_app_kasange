#!/bin/sh
set -eu

backup_file="${BACKUP_FILE:-}"
if [ -z "$backup_file" ]; then
  backup_file="$(find /backups -maxdepth 1 -type f -name 'kasange-*.dump' -print | sort | tail -n 1)"
fi
if [ -z "$backup_file" ] || [ ! -r "$backup_file" ]; then
  echo "Set BACKUP_FILE to a readable PostgreSQL dump" >&2
  exit 1
fi

pg_restore --list "$backup_file" >/dev/null
drill_db="kasange_restore_drill_$(date -u +%Y%m%dT%H%M%SZ)_$$"
created=0

cleanup() {
  if [ "$created" -eq 1 ]; then
    dropdb --if-exists --maintenance-db="${PGDATABASE:-postgres}" "$drill_db"
  fi
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM

createdb --maintenance-db="${PGDATABASE:-postgres}" "$drill_db"
created=1
pg_restore \
  --exit-on-error \
  --single-transaction \
  --no-owner \
  --no-acl \
  --dbname="$drill_db" \
  "$backup_file"
psql \
  --set=ON_ERROR_STOP=1 \
  --dbname="$drill_db" \
  --tuples-only \
  --no-align \
  --command="SELECT to_regclass('public.users') IS NOT NULL AND to_regclass('public.results') IS NOT NULL" \
  | grep -qx t
psql \
  --set=ON_ERROR_STOP=1 \
  --dbname="$drill_db" \
  --command="SELECT count(*) FROM users; SELECT count(*) FROM results;" \
  >/dev/null

echo "PostgreSQL backup restored and verified in ${drill_db}"
