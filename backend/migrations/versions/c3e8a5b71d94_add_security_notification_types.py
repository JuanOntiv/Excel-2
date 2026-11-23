"""add security notification types

Anade SECURITY_PASSWORD_CHANGED, SECURITY_ADMIN_PASSWORD_RESET y
SECURITY_ACCOUNT_DEACTIVATED al ENUM nativo `notificationtype`.

OJO: `ALTER TYPE ... ADD VALUE` no tiene inversa. Por eso el downgrade recrea
el tipo desde cero (renombrar -> crear el viejo -> recastear la columna ->
borrar el renombrado), que es lo unico que sobrevive al round-trip
`downgrade base` / `upgrade head` del CI. Las filas que usen alguno de los
valores nuevos se borran en el downgrade: no hay forma de representarlas en el
tipo antiguo, y son avisos, no datos de dominio.

Revision ID: c3e8a5b71d94
Revises: b7f1c9d2a4e0
Create Date: 2026-09-05 00:00:01.000000

"""
from typing import Sequence, Union

from alembic import op


# revision identifiers, used by Alembic.
revision: str = 'c3e8a5b71d94'
down_revision: Union[str, Sequence[str], None] = 'b7f1c9d2a4e0'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

_NEW_VALUES = (
    "SECURITY_PASSWORD_CHANGED",
    "SECURITY_ADMIN_PASSWORD_RESET",
    "SECURITY_ACCOUNT_DEACTIVATED",
)

_OLD_VALUES = (
    "RECURRING_EXECUTED",
    "RECURRING_PENDING",
    "GOAL_ACHIEVED",
    "GOAL_EXCEEDED",
    "GOAL_FAILED",
)


def upgrade() -> None:
    """Upgrade schema."""
    # IF NOT EXISTS para que re-aplicar sobre una BD creada con create_all()
    # (que ya trae el enum completo desde los modelos) no reviente.
    for value in _NEW_VALUES:
        op.execute(f"ALTER TYPE notificationtype ADD VALUE IF NOT EXISTS '{value}'")


def downgrade() -> None:
    """Downgrade schema."""
    values = ", ".join(f"'{v}'" for v in _NEW_VALUES)
    old_list = ", ".join(f"'{v}'" for v in _OLD_VALUES)

    # Sin esto, el USING de mas abajo falla al no poder castear los valores
    # nuevos al tipo antiguo.
    op.execute(f"DELETE FROM notifications WHERE type::text IN ({values})")

    op.execute("ALTER TYPE notificationtype RENAME TO notificationtype_old")
    op.execute(f"CREATE TYPE notificationtype AS ENUM ({old_list})")
    op.execute(
        "ALTER TABLE notifications ALTER COLUMN type TYPE notificationtype "
        "USING type::text::notificationtype"
    )
    op.execute("DROP TYPE notificationtype_old")
