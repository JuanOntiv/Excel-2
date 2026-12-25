"""add category icons

Revision ID: a4c1f7e2b935
Revises: 81f04fd10c77
Create Date: 2026-12-25
"""
import sqlalchemy as sa
from alembic import op

revision = "a4c1f7e2b935"
down_revision = "81f04fd10c77"
branch_labels = None
depends_on = None

# Claves de frontend/src/utils/categoryIcon.ts. Gana la primera palabra que aparezca.
GUESSES = (
    ("mascota", "paw"), ("gimnasio", "dumbbell"), ("streaming", "tv"), ("suscrip", "repeat"),
    ("cafe", "coffee"), ("comida", "utensils"), ("super", "cart"), ("transporte", "car"),
    ("gasolina", "fuel"), ("hogar", "sofa"), ("propiedad", "building"), ("renta", "house"),
    ("servicio", "zap"), ("regalo", "gift"), ("reembolso", "refund"), ("consultor", "briefcase"),
    ("dividendo", "chart"), ("inversion", "trending"), ("salario", "banknote"), ("sueldo", "banknote"),
    ("ingreso", "coins"), ("extra", "sparkles"), ("archiv", "archive"), ("salud", "health"),
    ("viaje", "plane"), ("entreten", "clapper"),
)


def upgrade() -> None:
    op.add_column("user_category_preferences", sa.Column("icon", sa.String(length=30), nullable=True))
    # Las categorías propias que ya existen dejan de mostrar solo la inicial.
    # Las de Finsy no necesitan fila: el frontend ya les pone icono por nombre.
    # Una sola sentencia para que también funcione con `alembic upgrade --sql`.
    cases = " ".join(
        f"WHEN strpos(translate(lower(name), 'áéíóúÁÉÍÓÚ', 'aeiouaeiou'), '{word}') > 0 THEN '{icon}'"
        for word, icon in GUESSES
    )
    op.execute(
        "INSERT INTO user_category_preferences "
        "(id, user_id, category_id, is_hidden, icon, created_at, updated_at) "
        f"SELECT gen_random_uuid(), user_id, id, false, CASE {cases} ELSE 'tag' END, now(), now() "
        "FROM categories WHERE user_id IS NOT NULL "
        "ON CONFLICT (user_id, category_id) DO UPDATE SET icon = EXCLUDED.icon"
    )


def downgrade() -> None:
    op.drop_column("user_category_preferences", "icon")
