"""Add general administrative and teacher activity audit.

Revision ID: 0004_activity
Revises: 0003_refresh
"""
from alembic import op
import sqlalchemy as sa


revision = "0004_activity"
down_revision = "0003_refresh"
branch_labels = None
depends_on = None


def upgrade() -> None:
    bind = op.get_bind()
    if "activity_audit" not in sa.inspect(bind).get_table_names():
        op.create_table(
            "activity_audit",
            sa.Column("id", sa.Integer(), primary_key=True),
            sa.Column("actor_id", sa.Integer(), nullable=False),
            sa.Column("action", sa.String(length=100), nullable=False),
            sa.Column("entity_type", sa.String(length=50), nullable=False),
            sa.Column("entity_id", sa.Integer(), nullable=True),
            sa.Column("details", sa.JSON(), nullable=True),
            sa.Column(
                "created_at",
                sa.DateTime(timezone=True),
                server_default=sa.func.now(),
                nullable=False,
            ),
            sa.ForeignKeyConstraint(
                ["actor_id"],
                ["users.id"],
                ondelete="RESTRICT",
            ),
        )
    indexes = {
        index["name"] for index in sa.inspect(bind).get_indexes("activity_audit")
    }
    for name, column in (
        ("ix_activity_audit_actor_id", "actor_id"),
        ("ix_activity_audit_action", "action"),
        ("ix_activity_audit_entity_type", "entity_type"),
        ("ix_activity_audit_entity_id", "entity_id"),
        ("ix_activity_audit_created_at", "created_at"),
    ):
        if name not in indexes:
            op.create_index(name, "activity_audit", [column])


def downgrade() -> None:
    bind = op.get_bind()
    if "activity_audit" in sa.inspect(bind).get_table_names():
        indexes = {
            index["name"] for index in sa.inspect(bind).get_indexes("activity_audit")
        }
        for name in (
            "ix_activity_audit_created_at",
            "ix_activity_audit_entity_id",
            "ix_activity_audit_entity_type",
            "ix_activity_audit_action",
            "ix_activity_audit_actor_id",
        ):
            if name in indexes:
                op.drop_index(name, table_name="activity_audit")
        op.drop_table("activity_audit")
