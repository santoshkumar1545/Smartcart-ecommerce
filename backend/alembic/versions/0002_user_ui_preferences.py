"""Add theme_preference and voice_assist_enabled to users

Revision ID: 0002_user_ui_prefs
Revises: 0001_initial
Create Date: 2026-12-02 19:10:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "0002_user_ui_prefs"
down_revision: Union[str, None] = "0001_initial"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("theme_preference", sa.String(length=10), nullable=False, server_default="light"),
    )
    op.add_column(
        "users",
        sa.Column("voice_assist_enabled", sa.Boolean(), nullable=False, server_default=sa.true()),
    )


def downgrade() -> None:
    op.drop_column("users", "voice_assist_enabled")
    op.drop_column("users", "theme_preference")
