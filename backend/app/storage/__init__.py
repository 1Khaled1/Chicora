from .base import Store
from .json_store import JsonStore


def make_store(config) -> Store:
    backend = config["STORAGE_BACKEND"]
    if backend == "json":
        return JsonStore(config["DATA_DIR"])
    if backend == "mariadb":
        from .mariadb_store import MariaDBStore
        return MariaDBStore(config["DATABASE_URL"])
    raise ValueError(f"Unknown STORAGE_BACKEND: {backend}")
