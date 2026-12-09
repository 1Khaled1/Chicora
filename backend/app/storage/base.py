"""Storage contract.

Every route talks to a `Store`, never to a file or a database directly. Phase 1 ships
`JsonStore` (a JSON file, good enough for the Render free plan demo). Phase 2 swaps in
`MariaDBStore` with the exact same methods, so no route changes when the OVH VPS arrives.
"""
from __future__ import annotations

from abc import ABC, abstractmethod
from typing import Any, Optional

Record = dict[str, Any]

COLLECTIONS = ("users", "products", "orders", "reset_tokens", "types", "brands", "departments",
               "categories")


class Store(ABC):
    @abstractmethod
    def all(self, collection: str) -> list[Record]: ...

    @abstractmethod
    def get(self, collection: str, record_id: str) -> Optional[Record]: ...

    @abstractmethod
    def find_one(self, collection: str, **fields: Any) -> Optional[Record]: ...

    @abstractmethod
    def insert(self, collection: str, record: Record) -> Record: ...

    @abstractmethod
    def update(self, collection: str, record_id: str, changes: Record) -> Optional[Record]: ...

    @abstractmethod
    def delete(self, collection: str, record_id: str) -> bool: ...
