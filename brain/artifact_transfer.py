"""Read-only registry inventory and immutable transfer of signed artifacts."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import sys

from psycopg import Error
from psycopg_pool import PoolTimeout

from .config import Settings
from .database import create_pool, scoped
from .learning import object_store
from .learning.datasets import TASKS
from .learning.storage import (atomic_write, dataset_path, model_file, shared_key, shared_path, signature,
                               verified_bytes, verify_envelope)


def inventory(scope, synthetic):
    with create_pool(Settings.load()) as pool, scoped(pool, *scope, read_only=True) as db:
        models = db.execute("""SELECT model_task, model_id, version, artifact_checksum, serializer,
                              dependency_metadata, status, previous_model_id, previous_model_version
                              FROM mehmaan_core.brain_models ORDER BY model_task, version, model_id""").fetchall()
        datasets = db.execute("""SELECT dataset_id, checksum FROM mehmaan_core.brain_datasets
                                WHERE version=1 AND real_samples=0 AND lineage->>'source'='synthetic'
                                  AND generator_configuration->>'generator'='1'
                                ORDER BY dataset_id""").fetchall() if synthetic else []
        return models, datasets


def bundle_bytes(root, key):
    path = shared_path(root, key)
    with path.open("rb") as stream:
        data = stream.read(object_store.MAX_ENVELOPE + 1)
    if len(data) > object_store.MAX_ENVELOPE:
        raise ValueError("Artifact exceeds the transfer size limit")
    return data


def transfer(args, path, checksum):
    key = shared_key(path)
    if args.action in ("inventory", "verify"):
        if source := os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT"):
            return len(verify_envelope(key, bundle_bytes(source, key), checksum))
        if args.action == "verify" and not os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
            raise ValueError("Verification requires the durable artifact store")
        return len(verified_bytes(path, checksum))
    if args.action == "export":
        if os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
            envelope = object_store.read(key)
        elif source := os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT"):
            envelope = bundle_bytes(source, key)
        else:
            data = verified_bytes(path, checksum)
            envelope = signature(key, data) + data
        payload = verify_envelope(key, envelope, checksum)
        if len(envelope) > object_store.MAX_ENVELOPE:
            raise ValueError("Artifact exceeds the transfer size limit")
        atomic_write(shared_path(args.bundle, key), envelope)
        return len(payload)
    envelope = bundle_bytes(args.bundle, key)
    payload = verify_envelope(key, envelope, checksum)
    if os.getenv("MEHMAAN_ARTIFACT_SHARED_WRITER") != "1":
        raise ValueError("Artifact import requires writer credentials")
    if os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
        object_store.publish(key, envelope)
        verify_envelope(key, object_store.read(key), checksum)
    elif destination := os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT"):
        atomic_write(shared_path(destination, key), envelope)
        verify_envelope(key, bundle_bytes(destination, key), checksum)
    else:
        raise ValueError("Artifact import requires private durable storage")
    return len(payload)


def run():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=("registry", "inventory", "export", "import", "verify"))
    parser.add_argument("--scope", nargs=2, default=("hotel", "hotel"), metavar=("KIND", "ID"))
    parser.add_argument("--bundle", type=Path)
    parser.add_argument("--include-synthetic-datasets", action="store_true")
    parser.add_argument("--require-active", action="store_true")
    args = parser.parse_args()
    kind, ident = args.scope
    if (kind, ident) != ("hotel", "hotel") and not (kind == "demo" and re.fullmatch(r"[a-f0-9]{64}", ident)):
        parser.error("Provide the verified registry scope")
    if args.action in ("export", "import") and args.bundle is None:
        parser.error("Export and import require a private bundle directory")
    models, datasets = inventory(args.scope, args.include_synthetic_datasets)
    active = {model["model_task"] for model in models if model["status"] == "active"}
    if args.require_active and active != set(TASKS):
        raise ValueError("Registry does not contain active versions of all four model families")
    if not models:
        raise ValueError("No models are registered in this scope")
    result = {"models": [], "synthetic_datasets": len(datasets)}
    if args.action == "registry":
        print(json.dumps({**result, "models": models}, default=str, indent=2))
        return
    for row in models:
        path = model_file(row)
        size = transfer(args, path, row["artifact_checksum"])
        result["models"].append({**row, "verified_bytes": size})
    for row in datasets:
        transfer(args, dataset_path(row["dataset_id"]), row["checksum"])
    print(json.dumps(result, default=str, indent=2))


if __name__ == "__main__":
    try:
        run()
    except (OSError, ValueError, RuntimeError, KeyError, Error, PoolTimeout) as error:
        sys.exit(f"Artifact transfer failed ({type(error).__name__}). Check scope, registry, storage and credentials.")
