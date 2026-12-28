"""Batch poller (v1): Finnhub REST quotes -> ClickHouse raw_trades."""

from __future__ import annotations

import logging
import os
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import requests
from dotenv import load_dotenv

from lib.clickhouse_client import get_clickhouse_client

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)

FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "")
FINNHUB_SYMBOLS = [
    s.strip().upper()
    for s in os.getenv("FINNHUB_SYMBOLS", "AAPL,MSFT").split(",")
    if s.strip()
]
POLL_INTERVAL_SECONDS = int(os.getenv("POLL_INTERVAL_SECONDS", "60"))
MOCK_MODE = os.getenv("MOCK_MODE", "0").lower() in {"1", "true", "yes"}

QUOTE_URL = "https://finnhub.io/api/v1/quote"

def fetch_quote(symbol: str) -> dict | None:
    """Fetch latest quote for a symbol from Finnhub REST API."""
    response = requests.get(
        QUOTE_URL,
        params={"symbol": symbol, "token": FINNHUB_API_KEY},
        timeout=15,
    )
    response.raise_for_status()
    data = response.json()
    if not data or data.get("c") is None or data.get("c") == 0:
        logger.warning("Empty or zero quote for %s: %s", symbol, data)
        return None
    return data


def quote_to_row(symbol: str, quote: dict) -> tuple:
    """Convert Finnhub quote payload to a raw_trades row."""
    trade_ts_seconds = quote.get("t") or int(time.time())
    trade_ts = datetime.fromtimestamp(trade_ts_seconds, tz=timezone.utc).replace(
        tzinfo=None
    )
    price = float(quote["c"])
    volume = float(quote.get("v", 0))
    return (symbol, price, volume, trade_ts)


def mock_quote(symbol: str) -> dict:
    """Deterministic sample quote for smoke tests without an API key."""
    now = int(time.time())
    seed = sum(ord(c) for c in symbol)
    return {
        "c": 100.0 + (seed % 50),
        "v": 1000.0 + (seed % 500),
        "t": now,
    }


def insert_trade(client, symbol: str, price: float, volume: float, trade_ts: datetime) -> None:
    client.insert(
        "raw_trades",
        [[symbol, price, volume, trade_ts]],
        column_names=["symbol", "price", "volume", "trade_ts"],
    )
    logger.info(
        "Inserted raw_trades row symbol=%s price=%s volume=%s trade_ts=%s",
        symbol,
        price,
        volume,
        trade_ts.isoformat(),
    )


def poll_once(client) -> int:
    """Poll all symbols once; return count of successful inserts."""
    inserted = 0
    for symbol in FINNHUB_SYMBOLS:
        try:
            if MOCK_MODE:
                quote = mock_quote(symbol)
            else:
                quote = fetch_quote(symbol)
            if quote is None:
                continue
            symbol_, price, volume, trade_ts = quote_to_row(symbol, quote)
            insert_trade(client, symbol_, price, volume, trade_ts)
            inserted += 1
        except requests.RequestException as exc:
            logger.error("Failed to fetch quote for %s: %s", symbol, exc)
        except Exception as exc:
            logger.exception("Failed to insert quote for %s: %s", symbol, exc)
    return inserted


def run_loop(run_once: bool = False) -> None:
    if not FINNHUB_SYMBOLS:
        raise ValueError("FINNHUB_SYMBOLS must list at least one symbol")
    if not MOCK_MODE and not FINNHUB_API_KEY:
        raise ValueError("FINNHUB_API_KEY is required unless MOCK_MODE=1")

    client = get_clickhouse_client()
    logger.info(
        "Starting batch poller symbols=%s interval=%ss mock=%s",
        FINNHUB_SYMBOLS,
        POLL_INTERVAL_SECONDS,
        MOCK_MODE,
    )

    while True:
        inserted = poll_once(client)
        logger.info("Poll complete: inserted %s row(s)", inserted)
        if run_once:
            break
        time.sleep(POLL_INTERVAL_SECONDS)


def main() -> None:
    run_once = "--once" in sys.argv
    try:
        run_loop(run_once=run_once)
    except ValueError as exc:
        logger.error("%s", exc)
        sys.exit(1)


if __name__ == "__main__":
    main()
