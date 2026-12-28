"""Natural-language query agent — use the Next.js web app for Grok-powered chat.

The dashboard at web/ uses Vercel AI SDK + Grok (xAI) for NL → SQL → ClickHouse → summary.
This module keeps SQL validation utilities used by tests.
"""

from __future__ import annotations

import re
import sys


class UnsafeQueryError(ValueError):
    """Raised when generated SQL is not a read-only SELECT."""


def strip_sql_fences(text: str) -> str:
    cleaned = text.strip()
    cleaned = re.sub(r"^```(?:sql)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def validate_select_query(query: str) -> str:
    """Ensure the query is a single read-only SELECT statement."""
    normalized = strip_sql_fences(query)
    if not normalized:
        raise UnsafeQueryError("Generated SQL was empty")

    if not re.match(r"^\s*SELECT\b", normalized, flags=re.IGNORECASE):
        raise UnsafeQueryError(
            f"Only SELECT queries are allowed; got: {normalized[:120]}"
        )

    forbidden = re.search(
        r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|TRUNCATE|GRANT|REVOKE|ATTACH|DETACH|OPTIMIZE|SYSTEM|KILL)\b",
        normalized,
        flags=re.IGNORECASE,
    )
    if forbidden:
        raise UnsafeQueryError(
            f"Forbidden statement detected ({forbidden.group(1)}): {normalized[:120]}"
        )

    return normalized


def main() -> None:
    print(
        "The AI agent now runs in the Next.js dashboard.\n"
        "  cd web && npm install && npm run dev\n"
        "  Open http://localhost:3000 and use the Grok chat panel.\n"
        "Set XAI_API_KEY in web/.env.local (see web/.env.local.example).",
        file=sys.stderr,
    )
    sys.exit(0)


if __name__ == "__main__":
    main()
