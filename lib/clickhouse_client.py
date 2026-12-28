"""Shared ClickHouse client factory (local Docker or ClickHouse Cloud)."""

from __future__ import annotations

import os

import clickhouse_connect
from dotenv import load_dotenv

load_dotenv()

CLICKHOUSE_HOST = os.getenv("CLICKHOUSE_HOST", "localhost")
CLICKHOUSE_PORT = int(os.getenv("CLICKHOUSE_PORT", "8123"))
CLICKHOUSE_USER = os.getenv("CLICKHOUSE_USER", "default")
CLICKHOUSE_PASSWORD = os.getenv("CLICKHOUSE_PASSWORD", "")
CLICKHOUSE_DATABASE = os.getenv("CLICKHOUSE_DATABASE", "default")
CLICKHOUSE_SECURE = os.getenv("CLICKHOUSE_SECURE", "0").lower() in {"1", "true", "yes"}


def get_clickhouse_client():
    kwargs: dict = {
        "host": CLICKHOUSE_HOST,
        "username": CLICKHOUSE_USER,
        "password": CLICKHOUSE_PASSWORD,
        "database": CLICKHOUSE_DATABASE,
    }
    if CLICKHOUSE_SECURE:
        kwargs["secure"] = True
        kwargs["port"] = CLICKHOUSE_PORT if CLICKHOUSE_PORT != 8123 else 8443
    else:
        kwargs["port"] = CLICKHOUSE_PORT

    return clickhouse_connect.get_client(**kwargs)
