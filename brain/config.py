"""Load service configuration without logging credentials."""
from dataclasses import dataclass, field
import os
from pathlib import Path
import re
from urllib.parse import parse_qs, urlsplit


@dataclass(frozen=True)
class Settings:
    database_url: str = field(repr=False)
    service_token: str = field(repr=False)

    @classmethod
    def load(cls):
        hosted = os.getenv("MEHMAAN_CORE_HOSTED") == "true"
        if os.getenv("MEHMAAN_CORE_ENABLED") != "true" or os.getenv("VERCEL") or os.getenv("VERCEL_ENV") == "production":
            raise RuntimeError("CORE service is disabled")
        credential = os.getenv("MEHMAAN_CORE_DATABASE_URL")
        if not credential and not hosted:
            path = Path(".mehmaan/core-development/runtime.env")
            if path.is_file():
                for line in path.read_text(encoding="utf8").splitlines():
                    if line.startswith("MEHMAAN_CORE_DATABASE_URL="):
                        credential = line.split("=", 1)[1]
                        break
        token = os.getenv("MEHMAAN_CORE_SERVICE_TOKEN", "")
        if not credential or len(token) < 32:
            raise RuntimeError("CORE database credentials and a service token are required")
        if hosted:
            host = os.getenv("MEHMAAN_CORE_NEON_HOST", "")
            database = os.getenv("MEHMAAN_CORE_NEON_DATABASE", "")
            verify_neon(credential, host, database, pooled=True)
            if len(os.getenv("MEHMAAN_ARTIFACT_TRUST_KEY", "").encode()) < 32:
                raise RuntimeError("Hosted CORE requires an artifact trust key")
            if bool(os.getenv("MEHMAAN_ARTIFACT_S3_BUCKET")) == bool(os.getenv("MEHMAAN_ARTIFACT_SHARED_ROOT")):
                raise RuntimeError("Hosted CORE requires one durable artifact store")
            return cls(credential, token)
        url = urlsplit(credential)
        params = parse_qs(url.query)
        host = os.getenv("MEHMAAN_CORE_DEV_HOST", "")
        neon = (host.startswith("ep-") and host.endswith(".neon.tech") and url.port in (None, 5432)
                and url.hostname == host.replace(".", "-pooler.", 1)
                and url.path == "/neondb" and params == {"sslmode": ["verify-full"]})
        local = (host == url.hostname == "127.0.0.1"
                 and url.path.startswith(("/mehmaan_core_test_", "/mehmaan_core_phase1_")) and not params)
        if url.username != "mehmaan_core_runtime" or not url.password or not (neon or local):
            raise RuntimeError("The CORE runtime database must be the verified development endpoint")
        return cls(credential, token)


def verify_neon(credential, host, database, pooled, runtime=True):
    try:
        url = urlsplit(credential)
        params = parse_qs(url.query, keep_blank_values=True)
        valid = (re.fullmatch(r"ep-[a-z0-9-]+\.[a-z0-9.-]+\.neon\.tech", host)
                 and not host.split(".")[0].endswith("-pooler")
                 and re.fullmatch(r"[A-Za-z0-9_-]+", database)
                 and url.hostname == (host.replace(".", "-pooler.", 1) if pooled else host)
                 and url.scheme in ("postgres", "postgresql") and url.port in (None, 5432)
                 and url.path == "/" + database and not url.fragment and url.username and url.password
                 and (url.username == "mehmaan_core_runtime" if runtime else url.username != "mehmaan_core_runtime")
                 and params in ({"sslmode": ["verify-full"]},
                                {"sslmode": ["verify-full"], "channel_binding": ["require"]}))
    except ValueError:
        valid = False
    if not valid:
        raise RuntimeError("PostgreSQL credentials do not match the verified Neon target")
