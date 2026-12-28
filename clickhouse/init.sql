CREATE TABLE IF NOT EXISTS raw_trades
(
    symbol     String,
    price      Float64,
    volume     Float64,
    trade_ts   DateTime64(3),
    ingested_at DateTime DEFAULT now()
)
ENGINE = MergeTree
ORDER BY (symbol, trade_ts);

CREATE TABLE IF NOT EXISTS minute_bars
(
    symbol       String,
    window_start DateTime,
    window_end   DateTime,
    open         Float64,
    high         Float64,
    low          Float64,
    close        Float64,
    volume       Float64,
    trade_count  UInt32,
    inserted_at  DateTime DEFAULT now()
)
ENGINE = ReplacingMergeTree(inserted_at)
ORDER BY (symbol, window_start);
