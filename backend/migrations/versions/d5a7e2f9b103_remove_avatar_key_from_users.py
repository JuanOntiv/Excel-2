"""Remove the predefined avatar from users.

Revision ID: d5a7e2f9b103
Revises: c3e8a5b71d94
"""

from alembic import op
import sqlalchemy as sa

revision = "d5a7e2f9b103"
down_revision = "c3e8a5b71d94"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.drop_column("users", "avatar_key")


def downgrade() -> None:
    op.add_column("users", sa.Column("avatar_key", sa.String(length=30), nullable=True))
