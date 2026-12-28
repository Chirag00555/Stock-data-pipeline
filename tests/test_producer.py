"""Unit tests for Finnhub Kafka producer serialization."""

from __future__ import annotations

import json
from unittest.mock import MagicMock, patch

import pytest

from producer.finnhub_producer import build_trade_record


def test_build_trade_record_schema():
    trade = {"s": "AAPL", "p": 189.5, "v": 100, "t": 1710000000123}
    record = build_trade_record(trade)

    assert set(record.keys()) == {"symbol", "price", "volume", "trade_ts"}
    assert record["symbol"] == "AAPL"
    assert record["price"] == 189.5
    assert record["volume"] == 100.0
    assert record["trade_ts"] == 1710000000123


@patch("producer.finnhub_producer.FINNHUB_SYMBOLS", ["AAPL"])
@patch("producer.finnhub_producer.FINNHUB_API_KEY", "test-key")
@patch("producer.finnhub_producer.create_producer")
def test_producer_publishes_json_record(mock_create_producer):
    from producer.finnhub_producer import FinnhubKafkaProducer

    mock_producer = MagicMock()
    mock_future = MagicMock()
    mock_producer.send.return_value = mock_future
    mock_create_producer.return_value = mock_producer

    producer = FinnhubKafkaProducer()
    producer.producer = mock_producer

    record = {
        "symbol": "MSFT",
        "price": 420.25,
        "volume": 50.0,
        "trade_ts": 1710000000456,
    }
    producer._publish_trade(record)

    mock_producer.send.assert_called_once()
    args, kwargs = mock_producer.send.call_args
    assert args[0] == "raw_trades"
    assert kwargs["key"] == "MSFT"
    assert kwargs["value"] == record

    serialized = json.dumps(kwargs["value"])
    parsed = json.loads(serialized)
    assert parsed["symbol"] == "MSFT"
    assert parsed["price"] == 420.25
    assert parsed["volume"] == 50.0
    assert parsed["trade_ts"] == 1710000000456
