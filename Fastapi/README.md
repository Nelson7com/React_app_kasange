# Kasange Academic API

## Setup

```powershell
cd Fastapi
python -m venv venv
copy .env.example .env
.\venv\Scripts\python.exe -m pip install -r requirements.txt
.\venv\Scripts\python.exe -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

Set `SECRET_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` and `CORS_ORIGINS` in `.env`
before running the application.
Set `REDIS_URL` when running multiple API workers so login, refresh, and
password-change rate limits are shared; without it, the limiter is local to
one process.

Apply database migrations before starting the API, including on an existing
database:

```powershell
python -m alembic upgrade head
```

SQLite connections enforce foreign keys. Alembic migrations add the unique
indexes for teacher/class and teacher/subject assignments; duplicate legacy
assignments must be resolved before those migrations can succeed.

API documentation:

- Swagger: `http://127.0.0.1:8000/docs`
- Readiness (checks the database): `http://127.0.0.1:8000/health`
- Public academics and aggregate statistics: `GET /public/academics`

The public academics endpoint exposes subject names and aggregate counts only.
Authenticated portal endpoints continue to require a bearer token.

Refresh tokens are single-use and belong to a per-login session. Reusing a
consumed token revokes that session family, including its replacement refresh
tokens and access tokens. Logging out revokes only the current session; changing
the password revokes all sessions. Older refresh tokens with a persisted `jti`
continue to work through the migration that backfills their session ID; tokens
issued before refresh-token persistence still require users to sign in again.
Refresh and password-change failures are rate-limited, and refresh request
tokens are limited to 4,096 characters.

Expired refresh-session records are removed in batches of at most 500 whenever
a refresh token is issued, keeping cleanup work bounded per authentication
request.

The list endpoints `GET /teacher/students`, `/teacher/results`,
`/admin/teachers`, `/admin/students`, and `/admin/results` accept optional
`skip` and `limit` query parameters. `limit` is capped at 500, and responses
include `X-Total-Count`. Omitting `limit` preserves the full-list response for
existing clients; portal pagination can be enabled by passing `limit`.

List filters:

- Teacher students: `class_id`, `q` (student name or registration number).
- Teacher results: `class_id`, `subject_id`, `term`, `exam_type`, `year`,
  `status`, `q` (student, registration number, subject, or teacher).
- Admin teachers: `q` (teacher name or email), `active`, `class_id`,
  `subject_id`.
- Admin students: `class_id`, `teacher_id`, `q` (student name or registration
  number).
- Admin results: `teacher_id`, `class_id`, `subject_id`, `term`, `exam_type`,
  `year`, `status`, `q` (student, registration number, subject, or teacher).

`status` is one of `draft`, `submitted`, `approved`, or `rejected`. Filters are
applied before pagination, so `X-Total-Count` reports the number of matches.

Teachers can import students with `POST /teacher/students/import` using
multipart field `file`. CSV headers must be `full_name,reg_number,class_id,gender`;
classes must be assigned to the authenticated teacher, and registration numbers
must be unique. Imports are all-or-nothing, report validation errors by CSV row,
and are limited to 1 MB and 500 rows. Use `?dry_run=true` to validate without
writing any records.

Teachers and admins can export their filtered result lists as CSV with
`GET /teacher/results/export.csv` and `GET /admin/results/export.csv`.
Exports use the same filters as their result-list endpoints, default to 5,000
rows, and support `skip` plus `limit` (maximum 10,000) for larger datasets.
`X-Total-Count` reports the total matching records across all export pages.

`GET /admin/activity-audit` returns a paginated, filterable activity log for
administrative changes, teacher profile/student changes, password resets, and
student CSV imports. It records actor, action, entity, and limited metadata;
passwords and student CSV contents are not stored in activity details.

To verify a PostgreSQL backup in an isolated, temporary PostgreSQL container,
restore it into a disposable database, and check the application tables, run
from the repository root:

```powershell
docker compose --profile backup-verify run --rm `
  -e BACKUP_FILE=/backups/kasange-<timestamp>.dump backup-restore-check
```

The temporary database is removed after the drill; the production database is
not modified. CI also runs backend tests and migrations against PostgreSQL and
performs this restore check.

Run integration tests:

```powershell
python -m pytest -q
```

## Database migrations

Create a migration after model changes:

```powershell
alembic revision --autogenerate -m "describe change"
alembic upgrade head
```

Run `alembic upgrade head` before starting a deployed API process. PostgreSQL
backups should be tested regularly with `pg_dump`.
