"""Add result audit and result status timestamps.

Revision ID: 0001_harden
Revises: 0000_initial
Create Date: 2026-11-23
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect


revision = "0001_harden"
down_revision = "0000_initial"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)

    if "result_audit" not in inspector.get_table_names():
        op.create_table(
            "result_audit",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("result_id", sa.Integer(), nullable=False),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("from_status", sa.String(length=20)),
            sa.Column("to_status", sa.String(length=20), nullable=False),
            sa.Column("reason", sa.String(length=255)),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
            ),
            sa.ForeignKeyConstraint(
                ["result_id"], ["results.id"], ondelete="CASCADE"
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"]),
        )
        op.create_index("ix_result_audit_result_id", "result_audit", ["result_id"])
        op.create_index("ix_result_audit_to_status", "result_audit", ["to_status"])
        op.create_index("ix_result_audit_user_id", "result_audit", ["user_id"])

    result_columns = {column["name"] for column in inspector.get_columns("results")}
    with op.batch_alter_table("results") as batch_op:
        if "resubmitted_at" not in result_columns:
            batch_op.add_column(sa.Column("resubmitted_at", sa.DateTime(timezone=True)))
        if "status_changed_by" not in result_columns:
            batch_op.add_column(sa.Column("status_changed_by", sa.Integer()))
        if "status_changed_at" not in result_columns:
            batch_op.add_column(sa.Column("status_changed_at", sa.DateTime(timezone=True)))


def downgrade() -> None:
    bind = op.get_bind()
    inspector = inspect(bind)
    if "results" in inspector.get_table_names():
        columns = {column["name"] for column in inspector.get_columns("results")}
        with op.batch_alter_table("results") as batch_op:
            for name in ("status_changed_at", "status_changed_by", "resubmitted_at"):
                if name in columns:
                    batch_op.drop_column(name)
    if "result_audit" in inspector.get_table_names():
        op.drop_table("result_audit")
