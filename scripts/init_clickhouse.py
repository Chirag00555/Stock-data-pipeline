"""Apply clickhouse/init.sql to the configured ClickHouse instance."""

from __future__ import annotations

import logging
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

from lib.clickhouse_client import get_clickhouse_client

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(message)s")
logger = logging.getLogger(__name__)

INIT_SQL = ROOT / "clickhouse" / "init.sql"


def main() -> None:
    sql = INIT_SQL.read_text()
    statements = [s.strip() for s in sql.split(";") if s.strip()]
    client = get_clickhouse_client()
    for statement in statements:
        logger.info("Executing: %s...", statement.split("\n")[0][:80])
        client.command(statement)
    logger.info("Schema applied (%s statements)", len(statements))


if __name__ == "__main__":
    main()
