"""Spark Structured Streaming: Kafka raw_trades -> 1-minute OHLCV -> ClickHouse."""

from __future__ import annotations

import logging
import os

from dotenv import load_dotenv
from pyspark.sql import DataFrame, SparkSession
from pyspark.sql.functions import (
    col,
    count,
    from_json,
    from_unixtime,
    lit,
    max as spark_max,
    max_by,
    min as spark_min,
    min_by,
    sum as spark_sum,
    window,
)
from pyspark.sql.types import DoubleType, LongType, StringType, StructField, StructType

load_dotenv()

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)

KAFKA_BOOTSTRAP = os.getenv("KAFKA_BOOTSTRAP_SERVERS", "localhost:9092")
KAFKA_TOPIC = os.getenv("KAFKA_TOPIC_RAW_TRADES", "raw_trades")
CHECKPOINT = os.getenv("SPARK_CHECKPOINT_LOCATION", "/tmp/spark-checkpoints/ohlcv")
TRIGGER_INTERVAL = os.getenv("SPARK_TRIGGER_INTERVAL", "30 seconds")

CLICKHOUSE_HOST = os.getenv("CLICKHOUSE_HOST", "localhost")
CLICKHOUSE_PORT = os.getenv("CLICKHOUSE_PORT", "8123")
CLICKHOUSE_USER = os.getenv("CLICKHOUSE_USER", "default")
CLICKHOUSE_PASSWORD = os.getenv("CLICKHOUSE_PASSWORD", "")
CLICKHOUSE_DATABASE = os.getenv("CLICKHOUSE_DATABASE", "default")
CLICKHOUSE_SECURE = os.getenv("CLICKHOUSE_SECURE", "0").lower() in {"1", "true", "yes"}

if CLICKHOUSE_SECURE:
    ch_port = CLICKHOUSE_PORT if CLICKHOUSE_PORT != "8123" else "8443"
    JDBC_URL = (
        f"jdbc:clickhouse://{CLICKHOUSE_HOST}:{ch_port}/{CLICKHOUSE_DATABASE}?ssl=true"
    )
else:
    JDBC_URL = f"jdbc:clickhouse://{CLICKHOUSE_HOST}:{CLICKHOUSE_PORT}/{CLICKHOUSE_DATABASE}"
JDBC_DRIVER = "com.clickhouse.jdbc.ClickHouseDriver"

TRADE_SCHEMA = StructType(
    [
        StructField("symbol", StringType(), False),
        StructField("price", DoubleType(), False),
        StructField("volume", DoubleType(), False),
        StructField("trade_ts", LongType(), False),
    ]
)


def build_spark() -> SparkSession:
    return (
        SparkSession.builder.appName("stream_to_clickhouse")
        .config("spark.sql.shuffle.partitions", "4")
        .getOrCreate()
    )


def read_kafka_stream(spark: SparkSession) -> DataFrame:
    return (
        spark.readStream.format("kafka")
        .option("kafka.bootstrap.servers", KAFKA_BOOTSTRAP)
        .option("subscribe", KAFKA_TOPIC)
        .option("startingOffsets", "latest")
        .option("failOnDataLoss", "false")
        .load()
    )


def build_minute_bars(kafka_df: DataFrame) -> DataFrame:
    json_df = kafka_df.selectExpr("CAST(value AS STRING) AS json_value")
    trades = json_df.select(from_json(col("json_value"), TRADE_SCHEMA).alias("trade")).select(
        "trade.*"
    )
    trades = trades.withColumn(
        "event_time",
        from_unixtime((col("trade_ts") / 1000).cast("double")).cast("timestamp"),
    )

    return (
        trades.withWatermark("event_time", "2 minutes")
        .groupBy(col("symbol"), window(col("event_time"), "1 minute"))
        .agg(
            min_by(col("price"), col("trade_ts")).alias("open"),
            spark_max(col("price")).alias("high"),
            spark_min(col("price")).alias("low"),
            max_by(col("price"), col("trade_ts")).alias("close"),
            spark_sum(col("volume")).alias("volume"),
            count(lit("*")).alias("trade_count"),
        )
        .select(
            col("symbol"),
            col("window.start").alias("window_start"),
            col("window.end").alias("window_end"),
            col("open"),
            col("high"),
            col("low"),
            col("close"),
            col("volume"),
            col("trade_count").cast("int").alias("trade_count"),
        )
    )


def write_to_clickhouse(batch_df: DataFrame, batch_id: int) -> None:
    if batch_df.rdd.isEmpty():
        logger.info("Batch %s empty; skipping", batch_id)
        return

    row_count = batch_df.count()
    logger.info("Writing batch %s with %s row(s) to ClickHouse", batch_id, row_count)
    (
        batch_df.write.format("jdbc")
        .option("url", JDBC_URL)
        .option("dbtable", "minute_bars")
        .option("user", CLICKHOUSE_USER)
        .option("password", CLICKHOUSE_PASSWORD)
        .option("driver", JDBC_DRIVER)
        .option("batchsize", "1000")
        .mode("append")
        .save()
    )


def main() -> None:
    spark = build_spark()
    spark.sparkContext.setLogLevel("WARN")

    bars = build_minute_bars(read_kafka_stream(spark))

    query = (
        bars.writeStream.outputMode("update")
        .foreachBatch(write_to_clickhouse)
        .option("checkpointLocation", CHECKPOINT)
        .trigger(processingTime=TRIGGER_INTERVAL)
        .start()
    )

    logger.info(
        "Streaming job started topic=%s checkpoint=%s trigger=%s",
        KAFKA_TOPIC,
        CHECKPOINT,
        TRIGGER_INTERVAL,
    )

    try:
        query.awaitTermination()
    except KeyboardInterrupt:
        logger.info("Stopping streaming query")
        query.stop()
        spark.stop()


if __name__ == "__main__":
    main()
