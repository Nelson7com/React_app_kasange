#!/bin/sh
set -eu

interval="${BACKUP_INTERVAL_SECONDS:-86400}"
retention_days="${BACKUP_RETENTION_DAYS:-30}"
case "${interval}:${retention_days}" in
  *[!0-9:]*|:*)
    echo "Backup interval and retention must be positive integers" >&2
    exit 1
    ;;
esac
if [ "$interval" -lt 1 ] || [ "$retention_days" -lt 1 ]; then
  echo "Backup interval and retention must be positive integers" >&2
  exit 1
fi
mkdir -p /backups

while true; do
  timestamp="$(date -u +%Y%m%dT%H%M%SZ)"
  destination="/backups/kasange-${timestamp}.dump"
  echo "Starting PostgreSQL backup: ${destination}"
  pg_dump --format=custom --no-owner --no-acl --file="${destination}"
  find /backups -type f -name 'kasange-*.dump' -mtime "+${retention_days}" -delete
  echo "PostgreSQL backup completed: ${destination}"
  sleep "${interval}"
done
