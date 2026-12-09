"""Phase 1 storage: one JSON file, guarded by a lock, written atomically.

Note: on the Render free plan the disk is ephemeral, so data resets on each deploy or
restart. That is accepted until MariaDB on the OVH VPS (see VISION.md).
"""
from __future__ import annotations

import copy
import json
import os
import tempfile
import threading
from pathlib import Path
from typing import Any, Optional

from .base import COLLECTIONS, Record, Store


class JsonStore(Store):
    def __init__(self, data_dir: Path):
        self._path = Path(data_dir) / "chicora.json"
        self._path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._data: dict[str, list[Record]] = {c: [] for c in COLLECTIONS}
        if self._path.exists():
            try:
                loaded = json.loads(self._path.read_text("utf-8"))
                for c in COLLECTIONS:
                    self._data[c] = list(loaded.get(c, []))
            except (OSError, ValueError):
                pass  # corrupt file: start clean rather than crash the shop

    def _flush(self) -> None:
        fd, tmp = tempfile.mkstemp(dir=self._path.parent, suffix=".tmp")
        with os.fdopen(fd, "w", encoding="utf-8") as fh:
            json.dump(self._data, fh, ensure_ascii=False, indent=1)
        os.replace(tmp, self._path)

    def _check(self, collection: str) -> list[Record]:
        if collection not in self._data:
            raise KeyError(f"unknown collection {collection}")
        return self._data[collection]

    def all(self, collection: str) -> list[Record]:
        with self._lock:
            return copy.deepcopy(self._check(collection))

    def get(self, collection: str, record_id: str) -> Optional[Record]:
        return self.find_one(collection, id=record_id)

    def find_one(self, collection: str, **fields: Any) -> Optional[Record]:
        with self._lock:
            for rec in self._check(collection):
                if all(rec.get(k) == v for k, v in fields.items()):
                    return copy.deepcopy(rec)
        return None

    def insert(self, collection: str, record: Record) -> Record:
        with self._lock:
            self._check(collection).append(copy.deepcopy(record))
            self._flush()
        return copy.deepcopy(record)

    def update(self, collection: str, record_id: str, changes: Record) -> Optional[Record]:
        with self._lock:
            for rec in self._check(collection):
                if rec.get("id") == record_id:
                    rec.update(copy.deepcopy(changes))
                    self._flush()
                    return copy.deepcopy(rec)
        return None

    def delete(self, collection: str, record_id: str) -> bool:
        with self._lock:
            items = self._check(collection)
            for i, rec in enumerate(items):
                if rec.get("id") == record_id:
                    items.pop(i)
                    self._flush()
                    return True
        return False
