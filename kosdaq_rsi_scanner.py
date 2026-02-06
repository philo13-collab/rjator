#!/usr/bin/env python3
"""Scan KOSDAQ tickers whose weekly RSI never exceeds a threshold in a period."""

from __future__ import annotations

import argparse
from dataclasses import dataclass
from datetime import datetime
from typing import Iterable

import numpy as np
import pandas as pd
import yfinance as yf

KOSDAQ_KRX_DOWNLOAD_URL = (
    "https://kind.krx.co.kr/corpgeneral/corpList.do?method=download&marketType=kosdaq"
)


@dataclass(frozen=True)
class ScanConfig:
    start: str
    end: str
    rsi_period: int
    max_rsi: float
    min_history: int


def fetch_kosdaq_tickers() -> pd.DataFrame:
    """Return DataFrame with columns: code, name, ticker."""
    tables = pd.read_html(KOSDAQ_KRX_DOWNLOAD_URL, header=0)
    if not tables:
        raise RuntimeError("Failed to fetch KOSDAQ tickers from KRX.")
    df = tables[0]
    df = df.rename(columns={"회사명": "name", "종목코드": "code"})
    df["code"] = df["code"].astype(str).str.zfill(6)
    df["ticker"] = df["code"] + ".KQ"
    return df[["code", "name", "ticker"]]


def compute_rsi(close: pd.Series, period: int) -> pd.Series:
    delta = close.diff()
    gain = delta.clip(lower=0)
    loss = -delta.clip(upper=0)
    avg_gain = gain.ewm(alpha=1 / period, adjust=False, min_periods=period).mean()
    avg_loss = loss.ewm(alpha=1 / period, adjust=False, min_periods=period).mean()
    rs = avg_gain / avg_loss.replace(0, np.nan)
    rsi = 100 - (100 / (1 + rs))
    return rsi


def fetch_weekly_prices(tickers: Iterable[str], start: str, end: str) -> pd.DataFrame:
    data = yf.download(
        list(tickers),
        start=start,
        end=end,
        interval="1wk",
        group_by="ticker",
        auto_adjust=True,
        threads=True,
        progress=False,
    )
    return data


def scan_tickers(df: pd.DataFrame, config: ScanConfig) -> pd.DataFrame:
    tickers = df["ticker"].tolist()
    price_data = fetch_weekly_prices(tickers, config.start, config.end)

    results = []
    for _, row in df.iterrows():
        ticker = row["ticker"]
        try:
            if isinstance(price_data.columns, pd.MultiIndex):
                close = price_data[ticker]["Close"].dropna()
            else:
                close = price_data["Close"].dropna()
        except KeyError:
            continue

        if close.empty or len(close) < config.min_history:
            continue

        rsi = compute_rsi(close, config.rsi_period)
        rsi_period = rsi.loc[config.start:config.end].dropna()
        if rsi_period.empty:
            continue

        if (rsi_period <= config.max_rsi).all():
            results.append(
                {
                    "code": row["code"],
                    "name": row["name"],
                    "ticker": ticker,
                    "max_rsi": float(rsi_period.max()),
                    "min_rsi": float(rsi_period.min()),
                    "weeks": int(rsi_period.shape[0]),
                }
            )

    return pd.DataFrame(results).sort_values(by=["max_rsi", "name"], ascending=[True, True])


def parse_args() -> ScanConfig:
    parser = argparse.ArgumentParser(
        description="Scan KOSDAQ tickers whose weekly RSI never exceeds a threshold."
    )
    parser.add_argument("--start", required=True, help="Start date (YYYY-MM-DD)")
    parser.add_argument("--end", required=True, help="End date (YYYY-MM-DD)")
    parser.add_argument("--rsi-period", type=int, default=14, help="RSI period length")
    parser.add_argument("--max-rsi", type=float, default=40, help="Maximum allowed RSI")
    parser.add_argument(
        "--min-history",
        type=int,
        default=20,
        help="Minimum number of weekly data points required",
    )
    args = parser.parse_args()

    try:
        datetime.fromisoformat(args.start)
        datetime.fromisoformat(args.end)
    except ValueError as exc:
        raise SystemExit("Dates must be in YYYY-MM-DD format.") from exc

    return ScanConfig(
        start=args.start,
        end=args.end,
        rsi_period=args.rsi_period,
        max_rsi=args.max_rsi,
        min_history=args.min_history,
    )


def main() -> None:
    config = parse_args()
    df = fetch_kosdaq_tickers()
    results = scan_tickers(df, config)

    if results.empty:
        print("No tickers matched the criteria.")
        return

    print(results.to_string(index=False))


if __name__ == "__main__":
    main()
