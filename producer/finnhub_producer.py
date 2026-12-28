"""Finnhub WebSocket producer: publishes live trades to Kafka."""

from __future__ import annotations

import json
import logging
import os
import sys
import time
from typing import Any

import websocket
from dotenv import load_dotenv
from kafka import KafkaProducer
from kafka.errors import KafkaConnectionError

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)

KAFKA_TOPIC = os.getenv("KAFKA_TOPIC_RAW_TRADES", "raw_trades")
KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
FINNHUB_API_KEY = os.getenv("FINNHUB_API_KEY", "")
FINNHUB_SYMBOLS = [
    s.strip().upper()
    for s in os.getenv("FINNHUB_SYMBOLS", "AAPL,MSFT").split(",")
    if s.strip()
]
WS_URL = f"wss://ws.finnhub.io?token={FINNHUB_API_KEY}"

BACKOFF_INITIAL_SECONDS = 1
BACKOFF_MAX_SECONDS = 60


def build_trade_record(trade: dict[str, Any]) -> dict[str, Any]:
    """Normalize a Finnhub trade payload into our Kafka record schema."""
    return {
        "symbol": trade["s"],
        "price": float(trade["p"]),
        "volume": float(trade.get("v", 0)),
        "trade_ts": int(trade["t"]),
    }


def create_producer() -> KafkaProducer:
    return KafkaProducer(
        bootstrap_servers=KAFKA_BOOTSTRAP.split(","),
        key_serializer=lambda k: k.encode("utf-8") if k else None,
        value_serializer=lambda v: json.dumps(v).encode("utf-8"),
        acks="all",
        retries=3,
    )


class FinnhubKafkaProducer:
    """WebSocket client that forwards Finnhub trades to Kafka."""

    def __init__(self) -> None:
        if not FINNHUB_API_KEY:
            raise ValueError("FINNHUB_API_KEY is required")
        if not FINNHUB_SYMBOLS:
            raise ValueError("FINNHUB_SYMBOLS must list at least one symbol")

        self.producer: KafkaProducer | None = None
        self.ws: websocket.WebSocketApp | None = None
        self._backoff = BACKOFF_INITIAL_SECONDS

    def _ensure_producer(self) -> KafkaProducer:
        if self.producer is None:
            self.producer = create_producer()
        return self.producer

    def _on_open(self, ws: websocket.WebSocketApp) -> None:
        logger.info("WebSocket connected; subscribing to %s", FINNHUB_SYMBOLS)
        self._backoff = BACKOFF_INITIAL_SECONDS
        for symbol in FINNHUB_SYMBOLS:
            ws.send(json.dumps({"type": "subscribe", "symbol": symbol}))
            logger.info("Subscribed to %s", symbol)

    def _publish_trade(self, record: dict[str, Any]) -> None:
        producer = self._ensure_producer()
        future = producer.send(
            KAFKA_TOPIC,
            key=record["symbol"],
            value=record,
        )
        future.get(timeout=10)
        logger.info(
            "Published trade symbol=%s price=%s volume=%s trade_ts=%s",
            record["symbol"],
            record["price"],
            record["volume"],
            record["trade_ts"],
        )

    def _on_message(self, _ws: websocket.WebSocketApp, message: str) -> None:
        payload = json.loads(message)
        if payload.get("type") != "trade":
            return

        for trade in payload.get("data", []):
            try:
                record = build_trade_record(trade)
                self._publish_trade(record)
            except (KeyError, TypeError, ValueError) as exc:
                logger.warning("Skipping malformed trade %s: %s", trade, exc)

    def _on_error(self, _ws: websocket.WebSocketApp, error: Exception) -> None:
        logger.error("WebSocket error: %s", error)

    def _on_close(
        self,
        _ws: websocket.WebSocketApp,
        close_status_code: int | None,
        close_msg: str | None,
    ) -> None:
        logger.warning(
            "WebSocket closed code=%s msg=%s",
            close_status_code,
            close_msg,
        )

    def run_forever(self) -> None:
        """Connect with exponential backoff until interrupted."""
        while True:
            try:
                self.ws = websocket.WebSocketApp(
                    WS_URL,
                    on_open=self._on_open,
                    on_message=self._on_message,
                    on_error=self._on_error,
                    on_close=self._on_close,
                )
                logger.info("Connecting to Finnhub WebSocket")
                self.ws.run_forever(ping_interval=30, ping_timeout=10)
            except KeyboardInterrupt:
                logger.info("Shutting down producer")
                break
            except KafkaConnectionError as exc:
                logger.error("Kafka unavailable: %s", exc)
            except Exception as exc:
                logger.exception("Unexpected error: %s", exc)

            sleep_seconds = self._backoff
            logger.info("Reconnecting in %s seconds", sleep_seconds)
            time.sleep(sleep_seconds)
            self._backoff = min(self._backoff * 2, BACKOFF_MAX_SECONDS)

        if self.producer is not None:
            self.producer.flush()
            self.producer.close()


def main() -> None:
    try:
        FinnhubKafkaProducer().run_forever()
    except ValueError as exc:
        logger.error("%s", exc)
        sys.exit(1)


if __name__ == "__main__":
    main()
