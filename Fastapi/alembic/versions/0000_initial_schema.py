"""Create application tables for new and existing deployments.

Revision ID: 0000_initial
Revises: None
"""
from alembic import op

from models import Base


revision = "0000_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    Base.metadata.create_all(bind=op.get_bind(), checkfirst=True)


def downgrade() -> None:
    Base.metadata.drop_all(bind=op.get_bind(), checkfirst=True)
