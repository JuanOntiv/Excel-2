"""Add pending email verifications.

Revision ID: 67a9df5306ba
Revises: d5a7e2f9b103
"""

from alembic import op
import sqlalchemy as sa

revision = "67a9df5306ba"
down_revision = "d5a7e2f9b103"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "email_verifications",
        sa.Column("mail", sa.String(150), primary_key=True),
        sa.Column("token_hash", sa.String(64), unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True)),
    )


def downgrade() -> None:
    op.drop_table("email_verifications")
