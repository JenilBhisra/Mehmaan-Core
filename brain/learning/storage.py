from hashlib import sha256
from hmac import compare_digest, digest
from functools import lru_cache
from importlib.metadata import version as installed_version
from io import BytesIO
import os
from pathlib import Path
import tempfile
from threading import Lock
from uuid import UUID

from .datasets import TASKS
from . import object_store


def dataset_path(dataset):
    return Path(".mehmaan/training-datasets") / str(UUID(str(dataset))) / "v1.json"


def model_path(task, model, version):
    if task not in TASKS or not isinstance(version, int) or version < 1:
        raise ValueError("Invalid model identity")
    return Path(os.getenv("MEHMAAN_ARTIFACT_ROOT", "brain/artifacts")) / task / str(UUID(str(model))) / f"v{version}" / "artifact.bin"


def shared_key(path):
    if path.name == "v1.json":
        return Path("datasets", path.parent.name, path.name)
    return Path("models", *path.parts[-4:])


def signature(key, value):
    secret = os.getenv("MEHMAAN_ARTIFACT_TRUST_KEY", "").encode()
    if len(secret) < 32:
        raise ValueError("Shared artifacts require an independently configured trust key")
    return digest(secret, key.as_posix().encode() + b"\x00" + sha256(value).digest(), "sha256")


def atomic_write(path, data):
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    checksum = sha256(data).hexdigest()
    with tempfile.TemporaryDirectory(dir=path.parent) as work:
        temporary = Path(work) / "candidate"
        with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "wb") as stream:
            stream.write(data)
            stream.flush()
            os.fsync(stream.fileno())
        try:
            os.link(temporary, path)
        except FileExistsError:
            if sha256(path.read_bytes()).hexdigest() != checksum:
                raise ValueError("Immutable artifact already exists with different bytes")
    return checksum


def shared_path(root, key):
    directory = Path(root).resolve()
    target = (directory / key).resolve()
    if not target.is_relative_to(directory):
        raise ValueError("Artifact escapes the shared storage root")
    return target


def publish(path, data):
    if os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
        if os.getenv("MEHMAAN_ARTIFACT_SHARED_WRITER") != "1":
            raise ValueError("Shared artifact publication requires a writer")
        key = shared_key(path)
        object_store.publish(key, signature(key, data) + data)
        return sha256(data).hexdigest()
    shared = os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT")
    if shared:
        if os.getenv("MEHMAAN_ARTIFACT_SHARED_WRITER") != "1":
            raise ValueError("Shared artifact publication requires a writer")
        key = shared_key(path)
        atomic_write(shared_path(shared, key), signature(key, data) + data)
    return atomic_write(path, data)


def encoded_model(bundle):
    import joblib

    stream = BytesIO()
    joblib.dump(bundle, stream, compress=3)
    return stream.getvalue()


def verified_bytes(path, checksum):
    if os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
        key = shared_key(path)
        return verify_envelope(key, object_store.read(key), checksum)
    shared = os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT")
    if shared:
        key = shared_key(path)
        if len(checksum) != 64 or any(character not in "0123456789abcdef" for character in checksum):
            raise ValueError("Invalid artifact digest")
        cache = Path(os.getenv("MEHMAAN_ARTIFACT_CACHE_ROOT", ".mehmaan/artifact-cache"))
        cached = shared_path(cache, Path(checksum, key))
        try:
            envelope = cached.read_bytes()
            return verify_envelope(key, envelope, checksum)
        except (FileNotFoundError, ValueError):
            envelope = shared_path(shared, key).read_bytes()
            value = verify_envelope(key, envelope, checksum)
            if not cached.exists():
                atomic_write(cached, envelope)
            return value
    else:
        value = path.read_bytes()
    if sha256(value).hexdigest() != checksum:
        raise ValueError("Artifact checksum mismatch")
    return value


def verify_envelope(key, envelope, checksum):
    signed, value = envelope[:32], envelope[32:]
    if not compare_digest(signed, signature(key, value)):
        raise ValueError("Shared artifact lacks a valid publisher signature")
    if sha256(value).hexdigest() != checksum:
        raise ValueError("Artifact checksum mismatch")
    return value


def dependencies():
    return {"scikit_learn": installed_version("scikit-learn"), "numpy": installed_version("numpy"),
            "scipy": installed_version("scipy"), "joblib": installed_version("joblib"), "schema": 1}


def model_file(row):
    root = Path(os.getenv("MEHMAAN_ARTIFACT_ROOT", "brain/artifacts")).resolve()
    path = model_path(row["model_task"], row["model_id"], row["version"]).resolve()
    if not path.is_relative_to(root):
        raise ValueError("Artifact escapes the configured root")
    return path


def decode_model(path, checksum, task):
    import joblib

    bundle = joblib.load(BytesIO(verified_bytes(path, checksum)))
    if bundle.get("task") != task or bundle.get("schema") != 1:
        raise ValueError("Artifact does not match the registered feature contract")
    return bundle


cached_model = lru_cache(maxsize=2)(decode_model)
model_load_lock = Lock()


def load_model(row, *, inference=False):
    if row["serializer"] != "joblib" or any(
        row["dependency_metadata"].get(key) != value for key, value in dependencies().items()
    ):
        raise ValueError("Incompatible artifact dependencies")
    path = model_file(row)
    if os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET"):
        with model_load_lock:
            loader = cached_model if inference else decode_model
            return loader(path, row["artifact_checksum"], row["model_task"])
    return decode_model(path, row["artifact_checksum"], row["model_task"])
