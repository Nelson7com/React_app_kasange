"""Track refresh-token families and revocation state.

Revision ID: 0005_refresh_families
Revises: 0004_activity
"""
from alembic import op
import sqlalchemy as sa


revision = "0005_refresh_families"
down_revision = "0004_activity"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if "refresh_sessions" not in sa.inspect(bind).get_table_names():
        return

    columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("refresh_sessions")
    }
    if "session_id" not in columns:
        op.add_column(
            "refresh_sessions",
            sa.Column("session_id", sa.String(length=32), nullable=True),
        )
    if "consumed_at" not in columns:
        op.add_column(
            "refresh_sessions",
            sa.Column("consumed_at", sa.DateTime(timezone=True), nullable=True),
        )
    if "revoked_at" not in columns:
        op.add_column(
            "refresh_sessions",
            sa.Column("revoked_at", sa.DateTime(timezone=True), nullable=True),
        )

    op.execute(
        sa.text(
            "UPDATE refresh_sessions SET session_id = jti WHERE session_id IS NULL"
        )
    )

    columns = {
        column["name"]: column
        for column in sa.inspect(bind).get_columns("refresh_sessions")
    }
    if columns["session_id"]["nullable"]:
        with op.batch_alter_table("refresh_sessions") as batch_op:
            batch_op.alter_column(
                "session_id",
                existing_type=sa.String(length=32),
                nullable=False,
            )

    indexes = {
        index["name"] for index in sa.inspect(bind).get_indexes("refresh_sessions")
    }
    if "ix_refresh_sessions_session_id" not in indexes:
        op.create_index(
            "ix_refresh_sessions_session_id",
            "refresh_sessions",
            ["session_id"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    if "refresh_sessions" not in sa.inspect(bind).get_table_names():
        return

    indexes = {
        index["name"] for index in sa.inspect(bind).get_indexes("refresh_sessions")
    }
    if "ix_refresh_sessions_session_id" in indexes:
        op.drop_index("ix_refresh_sessions_session_id", table_name="refresh_sessions")

    columns = {
        column["name"]
        for column in sa.inspect(bind).get_columns("refresh_sessions")
    }
    with op.batch_alter_table("refresh_sessions") as batch_op:
        for column_name in ("revoked_at", "consumed_at", "session_id"):
            if column_name in columns:
                batch_op.drop_column(column_name)
