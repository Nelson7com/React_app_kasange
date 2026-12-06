"""Persist one-time refresh-token sessions.

Revision ID: 0003_refresh
Revises: 0002_complete
"""
from alembic import op
import sqlalchemy as sa


revision = "0003_refresh"
down_revision = "0002_complete"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if "refresh_sessions" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "refresh_sessions",
            sa.Column("jti", sa.String(length=64), primary_key=True),
            sa.Column("user_id", sa.Integer(), nullable=False),
            sa.Column("token_version", sa.Integer(), nullable=False),
            sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        )
    indexes = {
        index["name"] for index in sa.inspect(bind).get_indexes("refresh_sessions")
    }
    if "ix_refresh_sessions_user_id" not in indexes:
        op.create_index(
            "ix_refresh_sessions_user_id",
            "refresh_sessions",
            ["user_id"],
        )
    if "ix_refresh_sessions_expires_at" not in indexes:
        op.create_index(
            "ix_refresh_sessions_expires_at",
            "refresh_sessions",
            ["expires_at"],
        )


def downgrade() -> None:
    bind = op.get_bind()
    if "refresh_sessions" in sa.inspect(bind).get_table_names():
        indexes = {
            index["name"] for index in sa.inspect(bind).get_indexes("refresh_sessions")
        }
        for name in (
            "ix_refresh_sessions_expires_at",
            "ix_refresh_sessions_user_id",
        ):
            if name in indexes:
                op.drop_index(name, table_name="refresh_sessions")
        op.drop_table("refresh_sessions")
