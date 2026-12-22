import asyncio
import os
from uuid import uuid4

import pytest
from sqlalchemy import create_engine, text
from sqlalchemy.exc import IntegrityError, OperationalError
from fastapi.testclient import TestClient
from fastapi import HTTPException
from pydantic import ValidationError

# Keep integration-test records out of the developer's local school database.
os.environ["DATABASE_URL"] = os.environ.get(
    "TEST_DATABASE_URL",
    "sqlite+aiosqlite:///:memory:",
)
os.environ["SECRET_KEY"] = "integration-test-secret-key-with-32-plus-bytes"
os.environ["ADMIN_EMAIL"] = "admin@test.kasange.ac.tz"
os.environ["ADMIN_PASSWORD"] = "TestAdmin123"

from main import app


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as test_client:
        yield test_client


def login(client: TestClient, email: str, password: str):
    return client.post(
        "/auth/login",
        data={"username": email, "password": password},
    )


def auth_headers(token: str):
    return {"Authorization": f"Bearer {token}"}


def test_health_and_login(client: TestClient):
    health = client.get("/health")
    assert health.status_code == 200
    assert health.json()["database"] == "ok"
    assert health.headers["x-content-type-options"] == "nosniff"
    assert health.headers["x-frame-options"] == "DENY"
    academics = client.get("/public/academics")
    assert academics.status_code == 200
    assert set(academics.json()) == {"teachers", "students", "classes", "subjects"}
    assert academics.json()["subjects"]
    assert all(
        isinstance(academics.json()[field], int)
        for field in ("teachers", "students", "classes")
    )
    assert all(isinstance(subject, str) for subject in academics.json()["subjects"])
    cors = client.options(
        "/public/academics",
        headers={
            "Origin": "http://127.0.0.1:5173",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert cors.status_code == 200
    assert cors.headers["access-control-allow-origin"] == "http://127.0.0.1:5173"
    assert login(client, "wrong@kasange.ac.tz", "wrong").status_code == 401

    response = login(client, "admin@test.kasange.ac.tz", "TestAdmin123")
    assert response.status_code == 200
    assert response.json()["role"] == "admin"
    assert response.json()["access_token"]


def test_health_reports_database_unavailable(monkeypatch):
    from main import health
    from sqlalchemy.ext.asyncio import AsyncEngine

    class FailedConnection:
        async def __aenter__(self):
            raise OperationalError("SELECT 1", {}, RuntimeError("database down"))

        async def __aexit__(self, *_args):
            return None

    monkeypatch.setattr(
        AsyncEngine,
        "connect",
        lambda _self: FailedConnection(),
    )
    with pytest.raises(HTTPException) as error:
        asyncio.run(health())
    assert error.value.status_code == 503


def test_sqlite_enforces_foreign_keys(client: TestClient):
    from database import engine

    if not engine.url.drivername.startswith("sqlite"):
        pytest.skip("SQLite-only foreign-key pragma check")

    async def foreign_keys_enabled():
        async with engine.connect() as connection:
            return await connection.scalar(text("PRAGMA foreign_keys"))

    assert asyncio.run(foreign_keys_enabled()) == 1


def test_sqlite_adds_missing_assignment_uniqueness():
    from database import ensure_sqlite_assignment_indexes

    sync_engine = create_engine("sqlite:///:memory:")
    with sync_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE teacher_assignments "
            "(id INTEGER PRIMARY KEY, teacher_id INTEGER, class_id INTEGER, subject_id INTEGER)"
        )
        ensure_sqlite_assignment_indexes(connection)
        connection.exec_driver_sql(
            "INSERT INTO teacher_assignments (teacher_id, class_id) VALUES (1, 2)"
        )
        with pytest.raises(IntegrityError):
            connection.exec_driver_sql(
                "INSERT INTO teacher_assignments (teacher_id, class_id) VALUES (1, 2)"
            )
        connection.exec_driver_sql(
            "INSERT INTO teacher_assignments (teacher_id, subject_id) VALUES (3, 4)"
        )
        with pytest.raises(IntegrityError):
            connection.exec_driver_sql(
                "INSERT INTO teacher_assignments (teacher_id, subject_id) VALUES (3, 4)"
            )
    sync_engine.dispose()


def test_auth_column_migration_is_safe_to_repeat():
    from database import ensure_user_auth_columns

    sync_engine = create_engine("sqlite:///:memory:")
    with sync_engine.begin() as connection:
        connection.exec_driver_sql(
            "CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(120))"
        )
        ensure_user_auth_columns(connection)
        ensure_user_auth_columns(connection)
        columns = {row["name"] for row in connection.exec_driver_sql("PRAGMA table_info(users)").mappings()}
        assert {"must_change_password", "token_version"} <= columns
    sync_engine.dispose()


def test_admin_role_is_required(client: TestClient):
    response = client.get("/admin/stats")
    assert response.status_code == 401

    admin = login(client, "admin@test.kasange.ac.tz", "TestAdmin123").json()
    headers = auth_headers(admin["access_token"])
    assert admin["must_change_password"] is True
    assert client.get("/admin/stats", headers=headers).status_code == 403
    change = client.post(
        "/auth/change-password",
        headers=headers,
        json={"old_password": "TestAdmin123", "new_password": "ChangedAdmin123"},
    )
    assert change.status_code == 200
    assert client.get(
        "/admin/stats",
        headers=auth_headers(change.json()["access_token"]),
    ).status_code == 200
    try:
        changed_login = login(client, "admin@test.kasange.ac.tz", "ChangedAdmin123")
        assert changed_login.status_code == 200
        assert changed_login.json()["role"] == "admin"
    finally:
        restored = client.post(
            "/auth/change-password",
            headers=auth_headers(change.json()["access_token"]),
            json={"old_password": "ChangedAdmin123", "new_password": "TestAdmin123"},
        )
        assert restored.status_code == 200

    restored_login = login(client, "admin@test.kasange.ac.tz", "TestAdmin123")
    assert restored_login.status_code == 200
    classes = client.get(
        "/classes",
        headers=auth_headers(restored_login.json()["access_token"]),
    )
    assert classes.status_code == 200
    assert [row["name"] for row in classes.json()] == [
        "Form 1A", "Form 1B", "Form 1C", "Form 1D",
        "Form 2A", "Form 2B", "Form 2C", "Form 2D", "Form 2E",
        "Form 3A", "Form 3B", "Form 3C", "Form 3D", "Form 3E",
        "Form 4A", "Form 4B", "Form 4C", "Form 4D",
    ]


def test_full_result_workflow(client: TestClient):
    suffix = uuid4().hex[:8]
    admin = login(client, "admin@test.kasange.ac.tz", "TestAdmin123").json()
    admin_headers = auth_headers(admin["access_token"])

    classes = client.get("/classes", headers=admin_headers).json()
    subjects = client.get("/subjects", headers=admin_headers).json()
    assert classes
    assert subjects

    created_class = client.post(
        "/admin/classes",
        headers=admin_headers,
        json={"name": f"Temporary Form {suffix}"},
    )
    assert created_class.status_code == 201
    test_class = created_class.json()
    duplicate_class = client.post(
        "/admin/classes",
        headers=admin_headers,
        json={"name": test_class["name"]},
    )
    assert duplicate_class.status_code == 409
    renamed_class = client.patch(
        f"/admin/classes/{test_class['id']}",
        headers=admin_headers,
        json={"name": f"Updated Form {suffix}"},
    )
    assert renamed_class.status_code == 200
    test_class = renamed_class.json()

    created_subject = client.post(
        "/admin/subjects",
        headers=admin_headers,
        json={"name": f"Temporary Subject {suffix}"},
    )
    assert created_subject.status_code == 201
    test_subject = created_subject.json()
    duplicate_subject = client.post(
        "/admin/subjects",
        headers=admin_headers,
        json={"name": test_subject["name"]},
    )
    assert duplicate_subject.status_code == 409
    renamed_subject = client.patch(
        f"/admin/subjects/{test_subject['id']}",
        headers=admin_headers,
        json={"name": f"Updated Subject {suffix}"},
    )
    assert renamed_subject.status_code == 200
    test_subject = renamed_subject.json()
    invalid_email = client.post(
        "/admin/teachers",
        headers=admin_headers,
        json={
            "name": f"Invalid Teacher {suffix}",
            "email": "not-an-email",
            "password": "Teacher123",
            "class_ids": [classes[0]["id"]],
            "subject_ids": [subjects[0]["id"]],
        },
    )
    assert invalid_email.status_code == 422

    invalid_assignment = client.post(
        "/admin/teachers",
        headers=admin_headers,
        json={
            "name": f"Invalid Assignment {suffix}",
            "email": f"invalid-{suffix}@kasange.ac.tz",
            "password": "Teacher123",
            "class_ids": [999999],
            "subject_ids": [subjects[0]["id"]],
        },
    )
    assert invalid_assignment.status_code == 422

    blank_teacher_name = client.post(
        "/admin/teachers",
        headers=admin_headers,
        json={
            "name": "  ",
            "email": f"blank-name-{suffix}@kasange.ac.tz",
            "password": "Teacher123",
            "class_ids": [classes[0]["id"]],
            "subject_ids": [subjects[0]["id"]],
        },
    )
    assert blank_teacher_name.status_code == 422
    short_teacher_password = client.post(
        "/admin/teachers",
        headers=admin_headers,
        json={
            "name": f"Short Password {suffix}",
            "email": f"short-password-{suffix}@kasange.ac.tz",
            "password": "Short1",
            "class_ids": [classes[0]["id"]],
            "subject_ids": [subjects[0]["id"]],
        },
    )
    assert short_teacher_password.status_code == 422

    teacher_email = f"test-{suffix}@kasange.ac.tz"
    create_teacher = client.post(
        "/admin/teachers",
        headers=admin_headers,
        json={
            "name": f"Test Mwalimu {suffix}",
            "email": teacher_email,
            "password": "Teacher123",
            "class_ids": [row["id"] for row in classes] + [test_class["id"]],
            "subject_ids": [row["id"] for row in subjects] + [test_subject["id"]],
        },
    )
    assert create_teacher.status_code == 200
    teacher_audit = client.get(
        "/admin/activity-audit?action=teacher.created&entity_type=teacher",
        headers=admin_headers,
    )
    assert teacher_audit.status_code == 200
    assert teacher_audit.headers["x-total-count"] == "1"
    assert teacher_audit.json()[0]["actor_email"] == "admin@test.kasange.ac.tz"
    assert teacher_audit.json()[0]["details"]["class_count"] == len(classes) + 1
    teacher_page = client.get("/admin/teachers?limit=1", headers=admin_headers)
    assert teacher_page.status_code == 200
    assert teacher_page.headers["x-total-count"] == "1"
    assert len(teacher_page.json()) == 1
    assert teacher_page.json()[0]["class_ids"]
    filtered_teacher_page = client.get(
        f"/admin/teachers?q={teacher_email}&active=true&class_id={test_class['id']}",
        headers=admin_headers,
    )
    assert filtered_teacher_page.status_code == 200
    assert filtered_teacher_page.headers["x-total-count"] == "1"
    assert filtered_teacher_page.json()[0]["email"] == teacher_email

    teacher_login = login(client, teacher_email, "Teacher123")
    assert teacher_login.status_code == 200
    assert teacher_login.json()["name"] == f"Test Mwalimu {suffix}"
    assert teacher_login.json()["must_change_password"] is True
    teacher_headers = auth_headers(teacher_login.json()["access_token"])
    assert client.get("/teacher/assignments", headers=teacher_headers).status_code == 403

    wrong_old_password = client.post(
        "/auth/change-password",
        headers=teacher_headers,
        json={"old_password": "WrongPassword123", "new_password": "PersonalTeacher123"},
    )
    assert wrong_old_password.status_code == 400
    same_password = client.post(
        "/auth/change-password",
        headers=teacher_headers,
        json={"old_password": "Teacher123", "new_password": "Teacher123"},
    )
    assert same_password.status_code == 400
    weak_password = client.post(
        "/auth/change-password",
        headers=teacher_headers,
        json={"old_password": "Teacher123", "new_password": "weakpassword"},
    )
    assert weak_password.status_code == 422

    changed_password = client.post(
        "/auth/change-password",
        headers=teacher_headers,
        json={"old_password": "Teacher123", "new_password": "PersonalTeacher123"},
    )
    assert changed_password.status_code == 200
    assert changed_password.json()["access_token"]
    changed_login = login(client, teacher_email, "PersonalTeacher123")
    assert changed_login.status_code == 200
    assert changed_login.json()["must_change_password"] is False
    teacher_headers = auth_headers(changed_login.json()["access_token"])
    assert client.get(
        "/admin/activity-audit",
        headers=teacher_headers,
    ).status_code == 403
    assert client.get("/teacher/stats", headers=teacher_headers).status_code == 200

    assignments = client.get("/teacher/assignments", headers=teacher_headers)
    assert assignments.status_code == 200
    assigned = assignments.json()
    assert assigned["classes"]
    assert assigned["subjects"]

    blank_student_name = client.post(
        "/teacher/students",
        headers=teacher_headers,
        json={
            "full_name": "  ",
            "reg_number": f"KSS/BLANK/{suffix}",
            "class_id": test_class["id"],
            "gender": "F",
        },
    )
    assert blank_student_name.status_code == 422
    blank_registration = client.post(
        "/teacher/students",
        headers=teacher_headers,
        json={
            "full_name": f"Test Student {suffix}",
            "reg_number": "   ",
            "class_id": test_class["id"],
            "gender": "F",
        },
    )
    assert blank_registration.status_code == 422

    create_student = client.post(
        "/teacher/students",
        headers=teacher_headers,
        json={
            "full_name": f"Test Student {suffix}",
            "reg_number": f"KSS/TEST/{suffix}",
            "class_id": test_class["id"],
            "gender": "F",
        },
    )
    assert create_student.status_code == 200

    students = client.get("/teacher/students", headers=teacher_headers).json()
    student = next(row for row in students if row["full_name"].endswith(suffix))
    assert student["gender"] == "F"
    student_update = client.patch(
        f"/teacher/students/{student['id']}",
        headers=teacher_headers,
        json={
            "full_name": f"Updated Student {suffix}",
            "class_name": test_class["name"],
        },
    )
    assert student_update.status_code == 200
    student_audit = client.get(
        f"/admin/activity-audit?action=student.updated&entity_id={student['id']}",
        headers=admin_headers,
    )
    assert student_audit.status_code == 200
    assert student_audit.headers["x-total-count"] == "1"
    assert student_audit.json()[0]["details"]["fields"] == [
        "class_name",
        "full_name",
    ]
    student = next(
        row for row in client.get("/teacher/students", headers=teacher_headers).json()
        if row["id"] == student["id"]
    )
    assert student["full_name"] == f"Updated Student {suffix}"
    student_page = client.get(
        "/teacher/students?skip=0&limit=1",
        headers=teacher_headers,
    )
    assert student_page.status_code == 200
    assert student_page.headers["x-total-count"] == "1"
    assert len(student_page.json()) == 1
    filtered_student_page = client.get(
        f"/teacher/students?class_id={test_class['id']}&q=Updated",
        headers=teacher_headers,
    )
    assert filtered_student_page.status_code == 200
    assert filtered_student_page.headers["x-total-count"] == "1"
    assert filtered_student_page.json()[0]["full_name"] == f"Updated Student {suffix}"
    assert client.get(
        "/teacher/students?q=No%20such%20student",
        headers=teacher_headers,
    ).json() == []
    dry_run_csv = (
        "full_name,reg_number,class_id,gender\n"
        f"CSV Dry Run {suffix},KSS/DRY/{suffix},{test_class['id']},M\n"
    ).encode()
    dry_run_import = client.post(
        "/teacher/students/import?dry_run=true",
        headers=teacher_headers,
        files={"file": ("students.csv", dry_run_csv, "text/csv")},
    )
    assert dry_run_import.status_code == 200
    assert dry_run_import.json() == {
        "valid_rows": 1,
        "imported": 0,
        "dry_run": True,
    }
    assert client.get(
        f"/teacher/students?q=CSV%20Dry%20Run%20{suffix}",
        headers=teacher_headers,
    ).json() == []

    unassigned_class = client.post(
        "/admin/classes",
        headers=admin_headers,
        json={"name": f"Unassigned Form {suffix}"},
    ).json()
    unassigned_csv = (
        "full_name,reg_number,class_id,gender\n"
        f"Unassigned Student {suffix},KSS/UNASSIGNED/{suffix},{unassigned_class['id']},F\n"
    ).encode()
    unassigned_import = client.post(
        "/teacher/students/import",
        headers=teacher_headers,
        files={"file": ("students.csv", unassigned_csv, "text/csv")},
    )
    assert unassigned_import.status_code == 422
    assert unassigned_import.json()["detail"]["errors"] == [
        {"row": 2, "errors": ["Darasa hili halijapangiwa kwa mwalimu"]}
    ]

    invalid_csv = (
        "full_name,reg_number,class_id,gender\n"
        f"CSV New {suffix},KSS/CSV/NEW/{suffix},{test_class['id']},F\n"
        f"Duplicate {suffix},KSS/TEST/{suffix},{test_class['id']},M\n"
    ).encode()
    rejected_import = client.post(
        "/teacher/students/import",
        headers=teacher_headers,
        files={"file": ("students.csv", invalid_csv, "text/csv")},
    )
    assert rejected_import.status_code == 422
    assert rejected_import.json()["detail"]["errors"] == [
        {"row": 3, "errors": ["Namba ya usajili tayari ipo"]}
    ]
    assert client.get(
        f"/teacher/students?q=CSV%20New%20{suffix}",
        headers=teacher_headers,
    ).json() == []

    valid_csv = (
        "full_name,reg_number,class_id,gender\n"
        f"CSV Imported {suffix},KSS/CSV/IMPORTED/{suffix},{test_class['id']},M\n"
    ).encode()
    imported = client.post(
        "/teacher/students/import",
        headers=teacher_headers,
        files={"file": ("students.csv", valid_csv, "text/csv")},
    )
    assert imported.status_code == 200
    assert imported.json() == {
        "valid_rows": 1,
        "imported": 1,
        "dry_run": False,
    }
    import_audit = client.get(
        "/admin/activity-audit?action=student.csv_imported",
        headers=admin_headers,
    )
    assert import_audit.status_code == 200
    assert import_audit.json()[0]["details"] == {"count": 1}
    assert "reg_number" not in import_audit.json()[0]["details"]
    assert len(
        client.get(
            f"/teacher/students?q=CSV%20Imported%20{suffix}",
            headers=teacher_headers,
        ).json()
    ) == 1
    next_student_page = client.get(
        "/teacher/students?skip=1&limit=1",
        headers=teacher_headers,
    )
    assert next_student_page.status_code == 200
    assert next_student_page.headers["x-total-count"] == "2"
    assert len(next_student_page.json()) == 1
    assert next_student_page.json()[0]["full_name"] == f"Updated Student {suffix}"
    admin_student_page = client.get(
        "/admin/students?limit=1",
        headers=admin_headers,
    )
    assert admin_student_page.status_code == 200
    assert admin_student_page.headers["x-total-count"] == "2"
    assert len(admin_student_page.json()) == 1
    filtered_admin_students = client.get(
        f"/admin/students?class_id={test_class['id']}&q=Updated",
        headers=admin_headers,
    )
    assert filtered_admin_students.status_code == 200
    assert filtered_admin_students.headers["x-total-count"] == "1"
    assert filtered_admin_students.json()[0]["full_name"] == f"Updated Student {suffix}"
    assert client.get(
        "/admin/students?limit=501",
        headers=admin_headers,
    ).status_code == 422

    other_class = next((row for row in classes if row["id"] != test_class["id"]), None)
    if other_class:
        mismatched_class_result = client.post(
            "/teacher/results",
            headers=teacher_headers,
            json={
                "class_id": other_class["id"],
                "subject_id": test_subject["id"],
                "term": "Term 1",
                "exam_type": "Midterm",
                "year": 2026,
                "items": [{"student_id": student["id"], "marks": 82}],
            },
        )
        assert mismatched_class_result.status_code == 400

    blank_term = client.post(
        "/teacher/results",
        headers=teacher_headers,
        json={
            "class_id": test_class["id"],
            "subject_id": test_subject["id"],
            "term": "   ",
            "exam_type": "Midterm",
            "year": 2026,
            "items": [{"student_id": student["id"], "marks": 82}],
        },
    )
    assert blank_term.status_code == 422

    create_result = client.post(
        "/teacher/results",
        headers=teacher_headers,
        json={
            "class_id": test_class["id"],
            "subject_id": test_subject["id"],
            "term": "Term 1",
            "exam_type": "Midterm",
            "year": 2026,
            "items": [{"student_id": student["id"], "marks": 82}],
        },
    )
    assert create_result.status_code == 200
    teacher_result_page = client.get(
        "/teacher/results?limit=1",
        headers=teacher_headers,
    )
    assert teacher_result_page.status_code == 200
    assert teacher_result_page.headers["x-total-count"] == "1"
    assert len(teacher_result_page.json()) == 1
    filtered_teacher_results = client.get(
        "/teacher/results?status=submitted"
        f"&class_id={test_class['id']}&subject_id={test_subject['id']}"
        "&term=Term%201&exam_type=Midterm&year=2026&q=Updated",
        headers=teacher_headers,
    )
    assert filtered_teacher_results.status_code == 200
    assert filtered_teacher_results.headers["x-total-count"] == "1"
    assert len(filtered_teacher_results.json()) == 1
    teacher_csv = client.get(
        "/teacher/results/export.csv?status=submitted",
        headers=teacher_headers,
    )
    assert teacher_csv.status_code == 200
    assert teacher_csv.headers["content-type"].startswith("text/csv")
    assert teacher_csv.headers["content-disposition"].endswith(
        'filename="teacher_results.csv"'
    )
    assert teacher_csv.headers["x-total-count"] == "1"
    assert "Updated Student" in teacher_csv.content.decode("utf-8-sig")
    assert client.get(
        "/admin/results/export.csv",
        headers=teacher_headers,
    ).status_code == 403
    no_submitted_results = client.get(
        "/teacher/results?status=approved",
        headers=teacher_headers,
    )
    assert no_submitted_results.status_code == 200
    assert no_submitted_results.headers["x-total-count"] == "0"
    admin_result_page = client.get(
        "/admin/results?limit=1",
        headers=admin_headers,
    )
    assert admin_result_page.status_code == 200
    assert admin_result_page.headers["x-total-count"] == "1"
    assert len(admin_result_page.json()) == 1
    filtered_admin_results = client.get(
        "/admin/results?status=submitted"
        f"&class_id={test_class['id']}&subject_id={test_subject['id']}"
        "&term=Term%201&exam_type=Midterm&year=2026&q=Updated",
        headers=admin_headers,
    )
    assert filtered_admin_results.status_code == 200
    assert filtered_admin_results.headers["x-total-count"] == "1"
    assert len(filtered_admin_results.json()) == 1
    admin_csv = client.get(
        "/admin/results/export.csv?status=submitted",
        headers=admin_headers,
    )
    assert admin_csv.status_code == 200
    assert admin_csv.headers["x-total-count"] == "1"
    assert "Updated Student" in admin_csv.content.decode("utf-8-sig")
    assert client.get(
        "/admin/results?class_id=999999",
        headers=admin_headers,
    ).json() == []
    assert client.get(
        "/admin/results?status=invalid",
        headers=admin_headers,
    ).status_code == 422

    duplicate_result = client.post(
        "/teacher/results",
        headers=teacher_headers,
        json={
            "class_id": test_class["id"],
            "subject_id": test_subject["id"],
            "term": "Term 1",
            "exam_type": "Midterm",
            "year": 2026,
            "items": [{"student_id": student["id"], "marks": 82}],
        },
    )
    assert duplicate_result.status_code == 409
    duplicate_student_results = client.post(
        "/teacher/results",
        headers=teacher_headers,
        json={
            "class_id": test_class["id"],
            "subject_id": test_subject["id"],
            "term": "Term 2",
            "exam_type": "Midterm",
            "year": 2026,
            "items": [
                {"student_id": student["id"], "marks": 80},
                {"student_id": student["id"], "marks": 85},
            ],
        },
    )
    assert duplicate_student_results.status_code == 422

    results = client.get("/teacher/results", headers=teacher_headers).json()
    result = next(row for row in results if row["student_id"] == student["id"])
    assert result["status"] == "submitted"
    assert result["grade"] == "A"
    assert result["year"] == 2026
    assert result["class_name"] == test_class["name"]
    assert result["subject"] == test_subject["name"]

    reject = client.post(
        f"/admin/results/{result['id']}/reject",
        headers=admin_headers,
        json={"reason": "Hakiki alama"},
    )
    assert reject.status_code == 200
    rejection_history = client.get(
        f"/admin/results/{result['id']}/audit",
        headers=admin_headers,
    )
    assert rejection_history.status_code == 200
    assert rejection_history.json()[0]["to_status"] == "rejected"
    assert client.delete(
        f"/teacher/results/{result['id']}", headers=teacher_headers
    ).status_code == 409
    retained_history = client.get(
        f"/admin/results/{result['id']}/audit",
        headers=admin_headers,
    )
    assert retained_history.status_code == 200
    assert retained_history.json()[0]["to_status"] == "rejected"
    assert client.post(
        f"/admin/results/{result['id']}/approve",
        headers=admin_headers,
        json={},
    ).status_code == 409
    assert client.post(
        f"/admin/results/{result['id']}/reject",
        headers=admin_headers,
        json={"reason": "Jaribio la transition"},
    ).status_code == 409

    edit = client.put(
        f"/teacher/results/{result['id']}",
        headers=teacher_headers,
        json={"marks": 88},
    )
    assert edit.status_code == 200

    approve = client.post(
        f"/admin/results/{result['id']}/approve",
        headers=admin_headers,
        json={},
    )
    assert approve.status_code == 200
    assert client.post(
        f"/admin/results/{result['id']}/reject",
        headers=admin_headers,
        json={"reason": "Matokeo yameidhinishwa"},
    ).status_code == 409

    approved = client.get("/admin/results", headers=admin_headers).json()
    approved_result = next(row for row in approved if row["id"] == result["id"])
    assert approved_result["status"] == "approved"
    assert approved_result["marks"] == 88
    audit = client.get(
        f"/admin/results/{result['id']}/audit",
        headers=admin_headers,
    )
    assert [row["to_status"] for row in audit.json()] == [
        "approved",
        "submitted",
        "rejected",
        "submitted",
    ]
    assert audit.json()[1]["marks_before"] == 82
    assert audit.json()[1]["marks_after"] == 88
    assert audit.json()[0]["actor_email"] == "admin@test.kasange.ac.tz"
    assert client.get("/teacher/stats", headers=teacher_headers).json() == {
        "students": 2,
        "results": 1,
        "pending": 0,
        "approved": 1,
        "rejected": 0,
    }
    assert client.delete(
        f"/teacher/students/{student['id']}", headers=teacher_headers
    ).status_code == 409

    assert client.delete(
        f"/admin/classes/{test_class['id']}", headers=admin_headers
    ).status_code == 409
    assert client.delete(
        f"/admin/subjects/{test_subject['id']}", headers=admin_headers
    ).status_code == 409

    teacher_rows = client.get("/admin/teachers", headers=admin_headers).json()
    teacher_row = next(row for row in teacher_rows if row["email"] == teacher_email)
    short_reset = client.post(
        f"/admin/teachers/{teacher_row['id']}/reset-password",
        headers=admin_headers,
        json={"password": "Short12"},
    )
    assert short_reset.status_code == 422
    reset = client.post(
        f"/admin/teachers/{teacher_row['id']}/reset-password",
        headers=admin_headers,
        json={"password": "UpdatedTeacher123"},
    )
    assert reset.status_code == 200
    reset_audit = client.get(
        f"/admin/activity-audit?action=teacher.password_reset&entity_id={teacher_row['id']}",
        headers=admin_headers,
    )
    assert reset_audit.status_code == 200
    assert reset_audit.json()[0]["details"] is None
    assert client.get("/teacher/stats", headers=teacher_headers).status_code == 401
    assert login(client, teacher_email, "Teacher123").status_code == 401
    updated_login = login(client, teacher_email, "UpdatedTeacher123")
    assert updated_login.status_code == 200
    changed_password = client.post(
        "/auth/change-password",
        headers=auth_headers(updated_login.json()["access_token"]),
        json={
            "old_password": "UpdatedTeacher123",
            "new_password": "ChangedTeacher123",
        },
    )
    assert changed_password.status_code == 200
    teacher_refresh_token = changed_password.json()["refresh_token"]
    teacher_headers = auth_headers(changed_password.json()["access_token"])

    invalid_assignment_update = client.put(
        f"/admin/teachers/{teacher_row['id']}",
        headers=admin_headers,
        json={"class_ids": [999999]},
    )
    assert invalid_assignment_update.status_code == 422

    deactivate = client.put(
        f"/admin/teachers/{teacher_row['id']}",
        headers=admin_headers,
        json={"active": False},
    )
    assert deactivate.status_code == 200
    assert client.get("/teacher/me", headers=teacher_headers).status_code == 401

    activate = client.put(
        f"/admin/teachers/{teacher_row['id']}",
        headers=admin_headers,
        json={"active": True},
    )
    assert activate.status_code == 200
    assert client.get("/teacher/me", headers=teacher_headers).status_code == 401
    assert client.post(
        "/auth/refresh",
        json={"refresh_token": teacher_refresh_token},
    ).status_code == 401

    refreshed_teacher_login = login(client, teacher_email, "ChangedTeacher123")
    assert refreshed_teacher_login.status_code == 200
    refreshed_teacher_tokens = refreshed_teacher_login.json()
    teacher_headers = auth_headers(refreshed_teacher_tokens["access_token"])
    deactivate_patch = client.patch(
        f"/admin/teachers/{teacher_row['id']}",
        headers=admin_headers,
        json={"is_active": False},
    )
    assert deactivate_patch.status_code == 200
    activate_patch = client.patch(
        f"/admin/teachers/{teacher_row['id']}",
        headers=admin_headers,
        json={"is_active": True},
    )
    assert activate_patch.status_code == 200
    assert client.get("/teacher/me", headers=teacher_headers).status_code == 401
    assert client.post(
        "/auth/refresh",
        json={"refresh_token": refreshed_teacher_tokens["refresh_token"]},
    ).status_code == 401


def test_password_validation_rejects_more_than_72_utf8_bytes():
    from schema import ChangePassword, TeacherCreate
    from compat import PasswordInput

    unicode_password = "A1" + ("x" * 71)
    for model, payload in (
        (ChangePassword, {"old_password": "OldPassword1", "new_password": unicode_password}),
        (TeacherCreate, {
            "email": "unicode-password@test.kasange.ac.tz",
            "password": unicode_password,
            "full_name": "Unicode Password Test",
            "phone": "1234567",
        }),
        (PasswordInput, {"password": unicode_password}),
    ):
        with pytest.raises(ValidationError):
            model.model_validate(payload)


def test_profile_summary_tracks_every_result_status():
    from schema import ProfileSummary

    summary = ProfileSummary(
        total_results=5,
        average_marks=72.4,
        draft_count=1,
        submitted_count=1,
        approved_count=2,
        rejected_count=1,
    )
    assert summary.approved_count == 2
    assert summary.rejected_count == 1


def test_redis_login_limiter_locks_and_clears_an_account():
    from fastapi import HTTPException
    from login_limiter import (
        check_login_limit,
        clear_login_failures,
        configure_login_limiter,
        record_login_failure,
    )

    class RedisStub:
        def __init__(self):
            self.values = {}

        async def ttl(self, key):
            return 900 if key in self.values else -2

        async def incr(self, key):
            self.values[key] = int(self.values.get(key, 0)) + 1
            return self.values[key]

        async def expire(self, key, _seconds):
            return key in self.values

        async def set(self, key, value, ex):
            self.values[key] = value
            return True

        async def delete(self, *keys):
            for key in keys:
                self.values.pop(key, None)

    async def verify_limiter():
        redis_stub = RedisStub()
        configure_login_limiter(redis_stub)
        try:
            for _ in range(5):
                await record_login_failure("blocked@example.test")
            with pytest.raises(HTTPException) as locked:
                await check_login_limit("blocked@example.test")
            assert locked.value.status_code == 429
            assert all("blocked@example.test" not in key for key in redis_stub.values)
            await clear_login_failures("blocked@example.test")
            await check_login_limit("blocked@example.test")
        finally:
            configure_login_limiter()

    asyncio.run(verify_limiter())


def test_login_lockout_and_refresh_token(client: TestClient):
    email = "lockout-rate-limit@test.kasange.ac.tz"
    for _ in range(5):
        response = login(client, email, "WrongPassword123")
        assert response.status_code in (401, 429)
    locked = login(client, email, "WrongPassword123")
    assert locked.status_code == 429

    login_response = login(
        client,
        "admin@test.kasange.ac.tz",
        "TestAdmin123",
    )
    assert login_response.status_code == 200
    tokens = login_response.json()
    assert tokens["refresh_token"]
    assert client.get(
        "/admin/stats",
        headers=auth_headers(tokens["access_token"]),
    ).status_code == 200
    assert client.get(
        "/admin/stats",
        headers=auth_headers(tokens["refresh_token"]),
    ).status_code == 401
    assert client.post(
        "/auth/refresh",
        json={"refresh_token": tokens["access_token"]},
    ).status_code == 401
    refresh_response = client.post(
        "/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert refresh_response.status_code == 200
    assert refresh_response.json()["access_token"]

    refresh_tokens = refresh_response.json()
    replayed_refresh = client.post(
        "/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert replayed_refresh.status_code == 401
    replayed_family_refresh = client.post(
        "/auth/refresh",
        json={"refresh_token": refresh_tokens["refresh_token"]},
    )
    assert replayed_family_refresh.status_code == 401
    assert client.get(
        "/admin/stats",
        headers=auth_headers(refresh_tokens["access_token"]),
    ).status_code == 401

    independent_session = login(
        client,
        "admin@test.kasange.ac.tz",
        "TestAdmin123",
    ).json()
    assert client.get(
        "/admin/stats",
        headers=auth_headers(independent_session["access_token"]),
    ).status_code == 200
    assert client.post(
        "/auth/refresh",
        json={"refresh_token": independent_session["refresh_token"]},
    ).status_code == 200

    logout_session = login(
        client,
        "admin@test.kasange.ac.tz",
        "TestAdmin123",
    ).json()
    retained_session = login(
        client,
        "admin@test.kasange.ac.tz",
        "TestAdmin123",
    ).json()
    logout_response = client.post(
        "/auth/logout",
        headers=auth_headers(logout_session["access_token"]),
    )
    assert logout_response.status_code == 204
    revoked_refresh = client.post(
        "/auth/refresh",
        json={"refresh_token": logout_session["refresh_token"]},
    )
    assert revoked_refresh.status_code == 401
    assert client.get(
        "/admin/stats",
        headers=auth_headers(logout_session["access_token"]),
    ).status_code == 401
    assert client.get(
        "/admin/stats",
        headers=auth_headers(retained_session["access_token"]),
    ).status_code == 200
    assert client.post(
        "/auth/refresh",
        json={"refresh_token": retained_session["refresh_token"]},
    ).status_code == 200


def test_refresh_request_rejects_unbounded_token(client: TestClient):
    response = client.post(
        "/auth/refresh",
        json={"refresh_token": "x" * 4097},
    )
    assert response.status_code == 422


def test_malformed_access_claims_return_unauthorized(client: TestClient):
    import jwt

    from Config import ALGORITHM, SECRET_KEY

    token = jwt.encode(
        {"sub": None, "role": "admin", "ver": 0, "type": "access"},
        SECRET_KEY,
        algorithm=ALGORITHM,
    )
    response = client.get(
        "/admin/stats",
        headers=auth_headers(token),
    )
    assert response.status_code == 401


def test_password_change_failures_are_rate_limited(client: TestClient):
    from login_limiter import clear_auth_failures

    email = "admin@test.kasange.ac.tz"
    access_token = login(client, email, "TestAdmin123").json()["access_token"]
    headers = auth_headers(access_token)
    def clear_password_limit():
        asyncio.run(clear_auth_failures(email, "password"))

    clear_password_limit()
    try:
        for _ in range(5):
            response = client.post(
                "/auth/change-password",
                headers=headers,
                json={
                    "old_password": "IncorrectAdminPassword123",
                    "new_password": "DifferentAdminPassword123",
                },
            )
            assert response.status_code == 400
        blocked = client.post(
            "/auth/change-password",
            headers=headers,
            json={
                "old_password": "TestAdmin123",
                "new_password": "DifferentAdminPassword123",
            },
        )
        assert blocked.status_code == 429
    finally:
        clear_password_limit()


def test_refresh_failures_are_rate_limited(client: TestClient):
    from login_limiter import clear_auth_failures

    client_ip = "testclient"
    asyncio.run(clear_auth_failures(client_ip, "refresh"))
    try:
        for _ in range(5):
            response = client.post(
                "/auth/refresh",
                json={"refresh_token": "not-a-valid-token"},
            )
            assert response.status_code == 401
        blocked = client.post(
            "/auth/refresh",
            json={"refresh_token": "not-a-valid-token"},
        )
        assert blocked.status_code == 429
    finally:
        asyncio.run(clear_auth_failures(client_ip, "refresh"))


def test_expired_refresh_cleanup_is_batched(client: TestClient):
    from datetime import datetime, timedelta, timezone

    from sqlalchemy import func, select

    from database import AsyncSessionFactory
    from models import RefreshSession, User
    from token_sessions import cleanup_expired_refresh_sessions

    async def verify_cleanup():
        async with AsyncSessionFactory() as db:
            user = await db.scalar(
                select(User).where(User.email == "admin@test.kasange.ac.tz")
            )
            assert user is not None
            now = datetime.now(timezone.utc)
            session_rows = [
                RefreshSession(
                    jti=uuid4().hex,
                    session_id=uuid4().hex,
                    user_id=user.id,
                    token_version=user.token_version,
                    expires_at=now - timedelta(days=1),
                )
                for _ in range(3)
            ]
            db.add_all(session_rows)
            await db.flush()
            removed = await cleanup_expired_refresh_sessions(db, batch_size=2)
            remaining = await db.scalar(
                select(func.count()).select_from(RefreshSession).where(
                    RefreshSession.jti.in_([row.jti for row in session_rows])
                )
            )
            assert removed == 2
            assert remaining == 1

    asyncio.run(verify_cleanup())
