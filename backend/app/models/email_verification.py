from datetime import datetime

from sqlalchemy import Column, DateTime
from sqlmodel import Field, SQLModel


class EmailVerification(SQLModel, table=True):
    __tablename__ = "email_verifications"

    mail: str = Field(primary_key=True, max_length=150)
    token_hash: str | None = Field(default=None, unique=True, max_length=64)
    expires_at: datetime | None = Field(default=None, sa_column=Column(DateTime(timezone=True)))
