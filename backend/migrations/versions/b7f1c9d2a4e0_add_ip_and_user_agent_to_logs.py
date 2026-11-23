"""add ip and user_agent to logs

Columnas para los eventos de seguridad (services/security_events.py). Solo las
rellenan esos eventos; el resto de logs las dejan en null, por eso son
nullable y no hace falta backfill.

Revision ID: b7f1c9d2a4e0
Revises: 3d914057eec7
Create Date: 2026-09-05 00:00:00.000000

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = 'b7f1c9d2a4e0'
down_revision: Union[str, Sequence[str], None] = '3d914057eec7'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    """Upgrade schema."""
    # 45 caracteres: lo que ocupa una IPv6 con zona o una IPv4 mapeada.
    op.add_column('logs', sa.Column('ip', sa.String(length=45), nullable=True))
    op.add_column('logs', sa.Column('user_agent', sa.String(length=255), nullable=True))


def downgrade() -> None:
    """Downgrade schema."""
    op.drop_column('logs', 'user_agent')
    op.drop_column('logs', 'ip')
