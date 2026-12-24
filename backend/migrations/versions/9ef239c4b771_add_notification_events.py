"""Add notification event types.

Revision ID: 9ef239c4b771
Revises: 67a9df5306ba
"""
from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

revision = "9ef239c4b771"
down_revision = "67a9df5306ba"
branch_labels = None
depends_on = None

NEW_VALUES = (
    "TRANSACTION_CREATED", "TRANSACTION_UPDATED", "TRANSACTION_DELETED",
    "SECURITY_ACCOUNT_REACTIVATED", "SECURITY_SESSIONS_CLOSED", "RECURRING_FAILED",
)
OLD_VALUES = (
    "RECURRING_EXECUTED", "RECURRING_PENDING", "GOAL_ACHIEVED",
    "GOAL_EXCEEDED", "GOAL_FAILED", "SECURITY_PASSWORD_CHANGED",
    "SECURITY_ADMIN_PASSWORD_RESET", "SECURITY_ACCOUNT_DEACTIVATED",
)


def upgrade():
    op.create_table(
        "recurring_failure_notices",
        sa.Column("recurring_id", postgresql.UUID(as_uuid=True), sa.ForeignKey("recurring_transactions.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("due_date", sa.Date(), primary_key=True),
    )
    for value in NEW_VALUES:
        op.execute(f"ALTER TYPE notificationtype ADD VALUE IF NOT EXISTS '{value}'")


def downgrade():
    op.drop_table("recurring_failure_notices")
    new_values = ", ".join(f"'{value}'" for value in NEW_VALUES)
    old_values = ", ".join(f"'{value}'" for value in OLD_VALUES)
    op.execute(f"DELETE FROM notifications WHERE type::text IN ({new_values})")
    op.execute("ALTER TYPE notificationtype RENAME TO notificationtype_old")
    op.execute(f"CREATE TYPE notificationtype AS ENUM ({old_values})")
    op.execute("ALTER TABLE notifications ALTER COLUMN type TYPE notificationtype USING type::text::notificationtype")
    op.execute("DROP TYPE notificationtype_old")
