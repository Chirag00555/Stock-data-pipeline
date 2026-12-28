"""Unit tests for query agent SQL safety guard."""

from __future__ import annotations

import pytest

from ai_agent.query_agent import UnsafeQueryError, validate_select_query


def test_accepts_simple_select():
    query = validate_select_query("SELECT symbol, volume FROM minute_bars LIMIT 10")
    assert query.startswith("SELECT")


def test_strips_markdown_fences():
    query = validate_select_query("```sql\nSELECT count(*) FROM minute_bars\n```")
    assert query == "SELECT count(*) FROM minute_bars"


@pytest.mark.parametrize(
    "bad_sql",
    [
        "DROP TABLE minute_bars",
        "INSERT INTO minute_bars VALUES ('AAPL', now(), now(), 1,2,3,4,5,6,1)",
        "DELETE FROM minute_bars WHERE symbol = 'AAPL'",
        "UPDATE minute_bars SET volume = 0",
        "WITH x AS (SELECT 1) DELETE FROM minute_bars",
    ],
)
def test_rejects_non_select_queries(bad_sql):
    with pytest.raises(UnsafeQueryError):
        validate_select_query(bad_sql)
