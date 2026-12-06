"""Complete audit fields, auth columns, and assignment indexes.

Revision ID: 0002_complete
Revises: 0001_harden
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0002_complete"
down_revision = "0001_harden"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    user_columns = {column["name"] for column in inspector.get_columns("users")}
    with op.batch_alter_table("users") as batch_op:
        if "must_change_password" not in user_columns:
            batch_op.add_column(
                sa.Column(
                    "must_change_password",
                    sa.Boolean(),
                    nullable=False,
                    server_default=sa.false(),
                )
            )
        if "token_version" not in user_columns:
            batch_op.add_column(
                sa.Column(
                    "token_version",
                    sa.Integer(),
                    nullable=False,
                    server_default="0",
                )
            )

    result_columns = {column["name"] for column in inspector.get_columns("results")}
    result_foreign_keys = {
        (
            tuple(foreign_key["constrained_columns"]),
            tuple(foreign_key["referred_columns"]),
        )
        for foreign_key in inspector.get_foreign_keys("results")
    }
    with op.batch_alter_table("results") as batch_op:
        if "resubmitted_at" not in result_columns:
            batch_op.add_column(sa.Column("resubmitted_at", sa.DateTime(timezone=True)))
        if "status_changed_by" not in result_columns:
            batch_op.add_column(sa.Column("status_changed_by", sa.Integer()))
        if "status_changed_at" not in result_columns:
            batch_op.add_column(sa.Column("status_changed_at", sa.DateTime(timezone=True)))
        if (("status_changed_by",), ("id",)) not in result_foreign_keys:
            batch_op.create_foreign_key(
                "fk_results_status_changed_by_users",
                "users",
                ["status_changed_by"],
                ["id"],
            )

    result_indexes = {
        index["name"] for index in inspect(bind).get_indexes("results")
    }
    if "ix_results_status_changed_by" not in result_indexes:
        op.create_index(
            "ix_results_status_changed_by",
            "results",
            ["status_changed_by"],
        )

    assignment_indexes = {
        tuple(index["column_names"])
        for index in inspector.get_indexes("teacher_assignments")
        if index["unique"]
    }
    assignment_indexes.update(
        tuple(constraint["column_names"])
        for constraint in inspector.get_unique_constraints("teacher_assignments")
    )
    for columns, name in (
        (("teacher_id", "class_id"), "uq_teacher_assignment_class"),
        (("teacher_id", "subject_id"), "uq_teacher_assignment_subject"),
    ):
        if columns not in assignment_indexes:
            op.create_index(name, "teacher_assignments", list(columns), unique=True)

    if "result_audit" not in inspector.get_table_names():
        raise RuntimeError("The result_audit table must exist before this revision")
    audit_columns = {
        column["name"] for column in inspect(bind).get_columns("result_audit")
    }
    with op.batch_alter_table("result_audit") as batch_op:
        if "marks_before" not in audit_columns:
            batch_op.add_column(sa.Column("marks_before", sa.Float()))
        if "marks_after" not in audit_columns:
            batch_op.add_column(sa.Column("marks_after", sa.Float()))

    audit_indexes = {
        index["name"] for index in inspect(bind).get_indexes("result_audit")
    }
    for name, column in (
        ("ix_result_audit_result_id", "result_id"),
        ("ix_result_audit_to_status", "to_status"),
        ("ix_result_audit_user_id", "user_id"),
    ):
        if name not in audit_indexes:
            op.create_index(name, "result_audit", [column])


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    assignment_index_names = {
        index["name"] for index in inspector.get_indexes("teacher_assignments")
    }
    for name in (
        "uq_teacher_assignment_class",
        "uq_teacher_assignment_subject",
    ):
        if name in assignment_index_names:
            op.drop_index(name, table_name="teacher_assignments")

    audit_index_names = {
        index["name"] for index in inspector.get_indexes("result_audit")
    }
    for name in (
        "ix_result_audit_result_id",
        "ix_result_audit_to_status",
        "ix_result_audit_user_id",
    ):
        if name in audit_index_names:
            op.drop_index(name, table_name="result_audit")

    result_indexes = {
        index["name"] for index in inspector.get_indexes("results")
    }
    if "ix_results_status_changed_by" in result_indexes:
        op.drop_index("ix_results_status_changed_by", table_name="results")
    with op.batch_alter_table("results") as batch_op:
        for foreign_key in inspector.get_foreign_keys("results"):
            if foreign_key.get("name") == "fk_results_status_changed_by_users":
                batch_op.drop_constraint(
                    "fk_results_status_changed_by_users",
                    type_="foreignkey",
                )

    audit_columns = {column["name"] for column in inspector.get_columns("result_audit")}
    with op.batch_alter_table("result_audit") as batch_op:
        for name in ("marks_after", "marks_before"):
            if name in audit_columns:
                batch_op.drop_column(name)

    user_columns = {column["name"] for column in inspector.get_columns("users")}
    with op.batch_alter_table("users") as batch_op:
        for name in ("token_version", "must_change_password"):
            if name in user_columns:
                batch_op.drop_column(name)
