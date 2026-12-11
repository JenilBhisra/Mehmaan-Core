"""The API and worker each own a small independent runtime pool."""
from contextlib import contextmanager
import logging
import os

import certifi
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool


def create_pool(settings):
    # libpq on Windows otherwise expects a private root.crt file.
    logging.getLogger("psycopg.pool").setLevel(logging.CRITICAL)
    options = {"row_factory": dict_row, "connect_timeout": 5, "prepare_threshold": None}
    if "sslmode=verify-full" in settings.database_url:
        options["sslrootcert"] = certifi.where()
        options["channel_binding"] = "require"
    hosted = os.getenv("MEHMAAN_CORE_HOSTED") == "true"
    return ConnectionPool(
        settings.database_url, min_size=0 if hosted else 1, max_size=2 if hosted else 4, timeout=5, open=False,
        kwargs=options,
    )


@contextmanager
def scoped(pool, kind, scope, *, read_only=False):
    with pool.connection() as connection, connection.transaction():
        if read_only:
            connection.execute("SET TRANSACTION READ ONLY")
        connection.execute(
            """SELECT set_config('statement_timeout', '5s', true),
                      set_config('mehmaan.scope_kind', %s, true), set_config('mehmaan.scope_id', %s, true)""",
            (kind, scope),
        )
        yield connection
