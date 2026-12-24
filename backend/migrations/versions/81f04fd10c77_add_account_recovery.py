"""Add account recovery and track verified registration addresses."""

from alembic import op
import sqlalchemy as sa

revision = "81f04fd10c77"
down_revision = "9ef239c4b771"
branch_labels = None
depends_on = None


def upgrade():
    op.add_column("users", sa.Column("email_verified", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("users", sa.Column("recovery_version", sa.Integer(), server_default="0", nullable=False))
    op.create_table(
        "account_recoveries",
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("token_hash", sa.String(64), unique=True, nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
    )


def downgrade():
    op.drop_table("account_recoveries")
    op.drop_column("users", "recovery_version")
    op.drop_column("users", "email_verified")
