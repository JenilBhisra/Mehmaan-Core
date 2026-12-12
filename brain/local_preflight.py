"""Check local CORE dependencies and active artifacts without changing PostgreSQL."""
import sys

# Import the service entry points as well as the ML stack before launching workers.
from . import main, worker  # noqa: F401
from .learning import worker as learning_worker  # noqa: F401
from .config import Settings
from .database import create_pool, scoped
from .learning.datasets import TASKS
from .learning.storage import dependencies, model_file, verified_bytes


def check():
    versions = dependencies()
    with create_pool(Settings.load()) as pool:
        with scoped(pool, "hotel", "hotel", read_only=True) as connection:
            registered = connection.execute(
                "SELECT scope_kind, scope_id FROM mehmaan_core.worker_scopes"
            ).fetchall()
        scopes = {("hotel", "hotel"), *((row["scope_kind"], row["scope_id"]) for row in registered)}
        count = 0
        for kind, scope in sorted(scopes):
            with scoped(pool, kind, scope, read_only=True) as connection:
                rows = connection.execute("""
                    SELECT model_task, model_id, version, artifact_checksum, dependency_metadata, serializer
                    FROM mehmaan_core.brain_models WHERE status = 'active'
                """).fetchall()
            if (kind, scope) == ("hotel", "hotel") and {row["model_task"] for row in rows} != set(TASKS):
                raise ValueError("Hotel scope requires all four active model families.")
            for row in rows:
                expected = row["dependency_metadata"]
                if row["serializer"] != "joblib" or any(expected.get(key) != value for key, value in versions.items()):
                    raise ValueError(f"Incompatible active model {row['model_id']} v{row['version']}.")
                path = model_file(row)
                try:
                    verified_bytes(path, row["artifact_checksum"])
                except (OSError, ValueError) as error:
                    raise ValueError(f"Missing or invalid active model {row['model_id']} v{row['version']}.") from error
                count += 1
    print(f"Python dependencies and {count} active model artifacts verified.")


if __name__ == "__main__":
    try:
        check()
    except ValueError as error:
        # Only display our own messages; database and filesystem exceptions can contain private values.
        text = str(error)
        if text.startswith(("Hotel scope requires", "Incompatible active model", "Missing or invalid active model")):
            sys.exit(text)
        sys.exit("CORE configuration or artifact metadata is invalid.")
    except Exception as error:
        sys.exit(f"Local CORE preflight failed ({type(error).__name__}).")
