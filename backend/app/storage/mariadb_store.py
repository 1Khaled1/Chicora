"""Phase 2 storage: MariaDB on the OVH VPS — NOT ACTIVE YET.

Plan (tracked in VISION.md):
  1. Uncomment SQLAlchemy + PyMySQL in requirements.txt.
  2. Apply backend/sql/schema.sql to the MariaDB instance.
  3. Implement the six `Store` methods below with SQLAlchemy Core.
  4. Set STORAGE_BACKEND=mariadb and DATABASE_URL=mysql+pymysql://... on the server.
  5. Write + run a one-off script that copies chicora.json into these tables.
"""
from __future__ import annotations

from .base import Store


class MariaDBStore(Store):  # pragma: no cover - placeholder until Phase 2
    def __init__(self, database_url: str):
        raise NotImplementedError(
            "MariaDB storage is planned for Phase 2 (OVH VPS). "
            "Use STORAGE_BACKEND=json for now."
        )

    def all(self, collection): raise NotImplementedError
    def get(self, collection, record_id): raise NotImplementedError
    def find_one(self, collection, **fields): raise NotImplementedError
    def insert(self, collection, record): raise NotImplementedError
    def update(self, collection, record_id, changes): raise NotImplementedError
    def delete(self, collection, record_id): raise NotImplementedError
