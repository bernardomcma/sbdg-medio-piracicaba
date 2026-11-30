"""Módulo de conexão com o PostgreSQL/PostGIS."""

import os
from contextlib import contextmanager

import psycopg2
from psycopg2.extras import RealDictCursor

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5433/infra_medio_piracicaba",
)


@contextmanager
def get_cursor(dict_cursor: bool = True):
    conn = psycopg2.connect(DATABASE_URL)
    try:
        cursor_factory = RealDictCursor if dict_cursor else None
        with conn.cursor(cursor_factory=cursor_factory) as cur:
            yield cur
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()
