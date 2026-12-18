"""Engine B: Quantitative Time-Series Analytics & Historical Event-Study Engine.

Computes realized volatility, return Z-scores (sigma), Sharpe/Sortino, VaR,
max drawdown, cross-asset beta/correlations, and filing event-study drift.
"""

from __future__ import annotations

import math
import threading
import time
from datetime import datetime, timezone
from typing import Any, Iterable
from urllib.parse import quote
from zoneinfo import ZoneInfo

import httpx
import numpy as np
import pandas as pd
from scipy import stats

TRADING_DAYS_PER_YEAR = 252
YAHOO_HEADERS = {"User-Agent": "Mozilla/5.0 (compatible; TrinityQuant/1.0)"}
_OHLCV_CACHE: dict[tuple[str, str, str], tuple[float, pd.DataFrame]] = {}
_OHLCV_LOCK = threading.Lock()
_BENCHMARK_TTL_SYMBOLS = {"SPY", "^NSEI", "^BSESN"}


def _session_dates_from_timestamps(timestamps: list[int], tz_name: str | None) -> pd.DatetimeIndex:
    """Convert Unix epoch seconds into exchange-local calendar dates (timezone-naive Midnight)."""
    try:
        tz = ZoneInfo(tz_name) if tz_name else timezone.utc
    except Exception:
        tz = timezone.utc
    dates = [datetime.fromtimestamp(int(ts), tz=tz).date() for ts in timestamps]
    return pd.to_datetime(dates)


def _infer_currency(symbol: str, meta: dict[str, Any] | None = None) -> str:
    cur = str((meta or {}).get("currency") or "").upper().strip()
    if cur:
        return cur
    upper = str(symbol or "").upper().strip()
    if upper.endswith((".NS", ".BO")) or upper in {"^NSEI", "^BSESN"}:
        return "INR"
    return "USD"


def _default_risk_free(currency: str) -> float:
    return 0.065 if str(currency).upper() == "INR" else 0.045


def _extract_quote_meta(payload: dict[str, Any], symbol: str) -> dict[str, Any]:
    meta = payload.get("meta") or {}
    market_state = str(meta.get("marketState") or "CLOSED").upper()
    reg_time = meta.get("regularMarketTime")
    tz_name = str(meta.get("exchangeTimezoneName") or "UTC")
    delay_min_raw = meta.get("exchangeDataDelayedBy")
    delay_min = int(delay_min_raw) if delay_min_raw is not None else None
    reg_iso = (
        datetime.fromtimestamp(int(reg_time), tz=timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
        if reg_time
        else None
    )
    if delay_min and delay_min > 0 and market_state == "REGULAR":
        basis = f"EXCHANGE_DELAYED_{delay_min}M"
    elif market_state == "REGULAR":
        basis = "SESSION_FEED_DELAY_UNVERIFIED"
    elif market_state in {"PRE", "POST", "PREPRE", "POSTPOST"}:
        basis = "EXTENDED_HOURS_UNVERIFIED"
    else:
        basis = "END_OF_DAY_CLOSE"

    return {
        "symbol": meta.get("symbol") or symbol,
        "currency": _infer_currency(symbol, meta),
        "exchangeName": meta.get("exchangeName") or meta.get("fullExchangeName") or "",
        "exchangeTimezone": tz_name,
        "instrumentType": meta.get("instrumentType") or "",
        "marketState": market_state,
        "exchangeDelayMinutes": delay_min,
        "dataBasis": basis,
        "provider": "Yahoo Finance Chart API v8 (unverified delay/SLA)",
        "regularMarketPrice": _safe_float(meta.get("regularMarketPrice"), 4),
        "previousClose": _safe_float(meta.get("chartPreviousClose") or meta.get("previousClose"), 4),
        "regularMarketDayHigh": _safe_float(meta.get("regularMarketDayHigh"), 4),
        "regularMarketDayLow": _safe_float(meta.get("regularMarketDayLow"), 4),
        "regularMarketVolume": int(meta["regularMarketVolume"]) if meta.get("regularMarketVolume") else None,
        "regularMarketTimeIso": reg_iso,
    }


def fetch_ohlcv_history(
    symbol: str,
    *,
    range_str: str = "2y",
    interval: str = "1d",
    timeout_sec: float = 12.0,
) -> pd.DataFrame:
    """Fetch real daily OHLCV history from Yahoo Finance chart endpoints (with short TTL cache)."""
    clean_sym = symbol.upper().strip()
    cache_key = (clean_sym, range_str, interval)
    ttl = 300.0 if clean_sym in _BENCHMARK_TTL_SYMBOLS else 120.0
    now = time.monotonic()
    with _OHLCV_LOCK:
        cached = _OHLCV_CACHE.get(cache_key)
        if cached and (now - cached[0]) < ttl:
            return cached[1].copy()

    encoded = quote(clean_sym, safe="")
    endpoints = [
        f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range={range_str}&interval={interval}&events=history",
        f"https://query2.finance.yahoo.com/v8/finance/chart/{encoded}?range={range_str}&interval={interval}&events=history",
    ]

    last_err: Exception | None = None
    payload: dict[str, Any] | None = None
    with httpx.Client(timeout=timeout_sec, headers=YAHOO_HEADERS) as client:
        for url in endpoints:
            try:
                resp = client.get(url)
                resp.raise_for_status()
                data = resp.json()
                if data.get("chart", {}).get("result"):
                    payload = data["chart"]["result"][0]
                    break
            except Exception as exc:
                last_err = exc

    if not payload:
        raise ValueError(f"Unable to fetch market history for {symbol}: {last_err}")

    quote_meta = _extract_quote_meta(payload, symbol)
    timestamps = payload.get("timestamp") or []
    quote_obj = (payload.get("indicators", {}).get("quote") or [{}])[0]
    adj_obj = (payload.get("indicators", {}).get("adjclose") or [{}])[0]

    closes = quote_obj.get("close") or []
    adj = adj_obj.get("adjclose") or closes
    opens = quote_obj.get("open") or closes
    highs = quote_obj.get("high") or closes
    lows = quote_obj.get("low") or closes
    vols = quote_obj.get("volume") or [0] * len(timestamps)

    df = pd.DataFrame({
        "date": _session_dates_from_timestamps(timestamps, quote_meta.get("exchangeTimezone")),
        "open": pd.to_numeric(opens, errors="coerce"),
        "high": pd.to_numeric(highs, errors="coerce"),
        "low": pd.to_numeric(lows, errors="coerce"),
        "close": pd.to_numeric(closes, errors="coerce"),
        "adjclose": pd.to_numeric(adj, errors="coerce"),
        "volume": pd.to_numeric(vols, errors="coerce"),
    })
    df["volume"] = df["volume"].fillna(0)
    df = df.dropna(subset=["close"]).drop_duplicates(subset=["date"]).sort_values("date")
    df["adjclose"] = df["adjclose"].fillna(df["close"])
    out = df.set_index("date")
    out.attrs["market_meta"] = quote_meta
    with _OHLCV_LOCK:
        if len(_OHLCV_CACHE) >= 150:
            _OHLCV_CACHE.clear()
        _OHLCV_CACHE[cache_key] = (time.monotonic(), out.copy())
    return out


def fetch_intraday_snapshot(symbol: str, *, timeout_sec: float = 8.0) -> dict[str, Any] | None:
    """Fetch 1-day 1m (or 5m fallback) intraday bars to compute live VWAP & session range."""
    encoded = quote(symbol.strip(), safe="")
    payload: dict[str, Any] | None = None
    used_interval = "1m"
    with httpx.Client(timeout=timeout_sec, headers=YAHOO_HEADERS) as client:
        for interval in ("1m", "5m"):
            try:
                url = f"https://query1.finance.yahoo.com/v8/finance/chart/{encoded}?range=1d&interval={interval}"
                resp = client.get(url)
                resp.raise_for_status()
                res_list = (resp.json().get("chart") or {}).get("result") or []
                if res_list and (res_list[0].get("timestamp") or []):
                    payload = res_list[0]
                    used_interval = interval
                    break
            except Exception:
                continue

    if not payload:
        return None

    meta = _extract_quote_meta(payload, symbol)
    ts = payload.get("timestamp") or []
    q = (payload.get("indicators", {}).get("quote") or [{}])[0]
    closes = q.get("close") or []
    highs = q.get("high") or closes
    lows = q.get("low") or closes
    vols = q.get("volume") or [0] * len(ts)

    valid_prices: list[float] = []
    valid_highs: list[float] = []
    valid_lows: list[float] = []
    pv_sum = 0.0
    v_sum = 0.0
    last_ts = None

    for i, c in enumerate(closes):
        if c is None:
            continue
        p = float(c)
        if not math.isfinite(p) or p <= 0:
            continue
        h = float(highs[i]) if i < len(highs) and highs[i] is not None else p
        l = float(lows[i]) if i < len(lows) and lows[i] is not None else p
        v = float(vols[i]) if i < len(vols) and vols[i] is not None else 0.0
        valid_prices.append(p)
        valid_highs.append(h)
        valid_lows.append(l)
        if v > 0 and math.isfinite(v):
            typical = (h + l + p) / 3.0
            pv_sum += typical * v
            v_sum += v
        if i < len(ts):
            last_ts = ts[i]

    if not valid_prices:
        return None

    latest_px = meta.get("regularMarketPrice") or valid_prices[-1]
    day_high = meta.get("regularMarketDayHigh") or max(valid_highs)
    day_low = meta.get("regularMarketDayLow") or min(valid_lows)
    vwap = (pv_sum / v_sum) if v_sum > 0 else None
    vs_vwap_pct = ((latest_px / vwap - 1.0) * 100.0) if vwap else None
    range_pos_pct = ((latest_px - day_low) / (day_high - day_low) * 100.0) if (day_high > day_low) else None

    try:
        tz = ZoneInfo(meta.get("exchangeTimezone") or "UTC")
    except Exception:
        tz = timezone.utc
    last_local = datetime.fromtimestamp(int(last_ts), tz=tz).strftime("%Y-%m-%d %H:%M %Z") if last_ts else None

    return {
        "interval": used_interval,
        "bars1dCount": len(valid_prices),
        "latestSessionPrice": _safe_float(latest_px, 4),
        "intradayVwap": _safe_float(vwap, 4),
        "vsVwapPct": _safe_float(vs_vwap_pct, 2),
        "dayHigh": _safe_float(day_high, 4),
        "dayLow": _safe_float(day_low, 4),
        "dayRangePositionPct": _safe_float(range_pos_pct, 1),
        "lastBarLocal": last_local,
        "quote": meta,
    }


def search_symbols(query: str, *, limit: int = 10, timeout_sec: float = 6.0) -> list[dict[str, Any]]:
    """Search Yahoo Finance symbols across global stocks, indices (SENSEX/NIFTY), crypto, FX, and ETFs."""
    clean = query.strip()
    if len(clean) < 1:
        return []
    url = f"https://query1.finance.yahoo.com/v1/finance/search?q={quote(clean)}&quotesCount={min(15, max(1, limit))}&newsCount=0"
    with httpx.Client(timeout=timeout_sec, headers=YAHOO_HEADERS) as client:
        resp = client.get(url)
        resp.raise_for_status()
        quotes = resp.json().get("quotes") or []

    out: list[dict[str, Any]] = []
    for q in quotes:
        sym = str(q.get("symbol") or "").strip()
        if not sym:
            continue
        out.append({
            "symbol": sym,
            "name": str(q.get("shortname") or q.get("longname") or sym),
            "exchange": str(q.get("exchDisp") or q.get("exchange") or ""),
            "type": str(q.get("quoteType") or q.get("typeDisp") or ""),
        })
        if len(out) >= limit:
            break
    return out


def _safe_float(val: Any, decimals: int = 4) -> float | None:
    if val is None:
        return None
    f = float(val)
    if not math.isfinite(f):
        return None
    return round(f, decimals)


def _price_series(df: pd.DataFrame) -> pd.Series:
    col = "adjclose" if "adjclose" in df.columns else "close"
    return pd.to_numeric(df[col], errors="coerce").dropna()


def _rolling_z_score(returns: pd.Series, lookback: int = 60) -> float | None:
    if len(returns) < 10:
        return None
    latest = float(returns.iloc[-1])
    hist = returns.iloc[-lookback - 1:-1] if len(returns) > lookback else returns.iloc[:-1]
    if len(hist) < 5:
        return None
    std = float(hist.std(ddof=1))
    if not math.isfinite(std) or std <= 1e-12:
        return 0.0
    mean = float(hist.mean())
    return (latest - mean) / std


def compute_quant_metrics(
    df: pd.DataFrame,
    *,
    symbol: str = "ASSET",
    benchmark_df: pd.DataFrame | None = None,
    benchmark_symbol: str = "SPY",
    risk_free_annual: float | None = None,
) -> dict[str, Any]:
    """Compute realized volatility, return Z-scores (sigma), Sharpe, full-period TDD Sortino, VaR, drawdown, and beta."""
    prices = _price_series(df)
    if len(prices) < 30:
        raise ValueError(f"Need at least 30 price bars for quant calculations (got {len(prices)})")

    market_meta = df.attrs.get("market_meta") or {}
    currency = _infer_currency(symbol, market_meta)
    effective_rf = float(risk_free_annual) if risk_free_annual is not None else _default_risk_free(currency)

    rets = prices.pct_change().dropna()
    log_rets = np.log(prices / prices.shift(1)).dropna()
    n_days = len(rets)

    latest_price = float(prices.iloc[-1])
    latest_date = prices.index[-1].strftime("%Y-%m-%d")

    ret_1d = float(rets.iloc[-1]) * 100.0
    ret_5d = float((prices.iloc[-1] / prices.iloc[-6]) - 1.0) * 100.0 if len(prices) >= 6 else None
    ret_20d = float((prices.iloc[-1] / prices.iloc[-21]) - 1.0) * 100.0 if len(prices) >= 21 else None
    total_ret = float((prices.iloc[-1] / prices.iloc[0]) - 1.0) * 100.0
    cagr = float((prices.iloc[-1] / prices.iloc[0]) ** (TRADING_DAYS_PER_YEAR / n_days) - 1.0) * 100.0

    vol_20d = float(log_rets.iloc[-20:].std(ddof=1) * math.sqrt(TRADING_DAYS_PER_YEAR) * 100.0) if len(log_rets) >= 20 else None
    vol_60d = float(log_rets.iloc[-60:].std(ddof=1) * math.sqrt(TRADING_DAYS_PER_YEAR) * 100.0) if len(log_rets) >= 60 else None
    vol_full = float(log_rets.std(ddof=1) * math.sqrt(TRADING_DAYS_PER_YEAR) * 100.0)

    z_1d = _rolling_z_score(log_rets, lookback=60)
    rets_5d = np.log(prices / prices.shift(5)).dropna()
    z_5d = _rolling_z_score(rets_5d, lookback=60)

    rf_daily = effective_rf / TRADING_DAYS_PER_YEAR
    excess = rets - rf_daily
    std_daily = float(rets.std(ddof=1))
    sharpe = (float(excess.mean()) / std_daily * math.sqrt(TRADING_DAYS_PER_YEAR)) if std_daily > 1e-12 else 0.0

    # Full-period Target Downside Deviation (Sortino & Price / CFA Institute convention):
    # days above target contribute zero downside rather than truncating the sample denominator.
    clipped_downside = np.minimum(excess.to_numpy(dtype=float), 0.0)
    tdd_daily = float(np.sqrt(np.mean(np.square(clipped_downside)))) if len(clipped_downside) > 0 else 0.0
    sortino = (float(excess.mean()) / tdd_daily * math.sqrt(TRADING_DAYS_PER_YEAR)) if tdd_daily > 1e-12 else 0.0

    rolling_peak = prices.cummax()
    drawdown_series = (prices / rolling_peak) - 1.0
    max_dd_pct = float(drawdown_series.min()) * 100.0
    trough_date = drawdown_series.idxmin()
    peak_slice = prices.loc[:trough_date]
    peak_date = peak_slice.idxmax()

    var_95_1d = float(np.percentile(rets.to_numpy(), 5)) * 100.0
    pct_rank_1d = float(stats.percentileofscore(rets.iloc[:-1].to_numpy(), float(rets.iloc[-1]))) if len(rets) > 10 else None

    abs_z = abs(z_1d) if z_1d is not None else 0.0
    regime = "EXTREME_SIGMA" if abs_z >= 2.5 else ("ELEVATED_SIGMA" if abs_z >= 1.75 else "NORMAL")

    benchmark_stats = None
    if benchmark_df is not None and not benchmark_df.empty:
        bench_prices = _price_series(benchmark_df)
        bench_rets = bench_prices.pct_change().dropna()
        joined = pd.concat([rets.rename("asset"), bench_rets.rename("bench")], axis=1, join="inner").dropna()
        if len(joined) >= 30:
            bench_var = float(joined["bench"].var(ddof=1))
            beta_full = float(joined["asset"].cov(joined["bench"]) / bench_var) if bench_var > 1e-12 else None
            corr_full = float(joined["asset"].corr(joined["bench"]))
            corr_30d = float(joined.iloc[-30:]["asset"].corr(joined.iloc[-30:]["bench"])) if len(joined) >= 30 else None
            benchmark_stats = {
                "benchmark": benchmark_symbol,
                "overlappingDays": len(joined),
                "beta": _safe_float(beta_full, 3),
                "correlationFull": _safe_float(corr_full, 3),
                "correlation30d": _safe_float(corr_30d, 3),
                "correlationShift": _safe_float((corr_30d - corr_full), 3) if (corr_30d is not None and math.isfinite(corr_full)) else None,
            }

    return {
        "symbol": symbol,
        "currency": currency,
        "asOfDate": latest_date,
        "barsAnalyzed": len(prices),
        "latestPrice": _safe_float(latest_price, 4),
        "quote": market_meta or None,
        "returnsPct": {
            "1d": _safe_float(ret_1d, 2),
            "5d": _safe_float(ret_5d, 2),
            "20d": _safe_float(ret_20d, 2),
            "totalPeriod": _safe_float(total_ret, 2),
            "annualizedCagr": _safe_float(cagr, 2),
        },
        "volatilityAnnualPct": {
            "20d": _safe_float(vol_20d, 2),
            "60d": _safe_float(vol_60d, 2),
            "fullPeriod": _safe_float(vol_full, 2),
        },
        "sigma": {
            "zScore1d": _safe_float(z_1d, 2),
            "zScore5d": _safe_float(z_5d, 2),
            "percentileRank1d": _safe_float(pct_rank_1d, 1),
            "percentileBasis": "signed_daily_return_percentile",
            "signalRegime": regime,
        },
        "risk": {
            "sharpeRatio": _safe_float(sharpe, 2),
            "sortinoRatio": _safe_float(sortino, 2),
            "sortinoConvention": "full_period_target_downside_deviation",
            "riskFreeAnnualPct": round(effective_rf * 100.0, 2),
            "riskFreeSource": "user_override" if risk_free_annual is not None else "static_currency_benchmark_assumption",
            "historicalVar95DailyPct": _safe_float(var_95_1d, 2),
            "maxDrawdownPct": _safe_float(max_dd_pct, 2),
            "drawdownPeakDate": peak_date.strftime("%Y-%m-%d"),
            "drawdownTroughDate": trough_date.strftime("%Y-%m-%d"),
        },
        "benchmarkRelative": benchmark_stats,
    }


def _summarize_horizon(values: list[float]) -> dict[str, Any]:
    if not values:
        return {"count": 0}
    arr = np.asarray(values, dtype=float)
    t_stat, p_val = (None, None)
    if len(arr) >= 2 and float(np.std(arr, ddof=1)) > 1e-12:
        res = stats.ttest_1samp(arr, popmean=0.0)
        t_stat = _safe_float(res.statistic, 3)
        p_val = _safe_float(res.pvalue, 4)
    return {
        "count": int(len(arr)),
        "medianPct": _safe_float(np.median(arr), 2),
        "meanPct": _safe_float(np.mean(arr), 2),
        "winRatePct": _safe_float(np.mean(arr > 0) * 100.0, 1),
        "minPct": _safe_float(np.min(arr), 2),
        "maxPct": _safe_float(np.max(arr), 2),
        "tStat": t_stat,
        "pValue": p_val,
    }


def run_event_study(
    df: pd.DataFrame,
    event_dates: Iterable[str],
    *,
    symbol: str = "ASSET",
    benchmark_df: pd.DataFrame | None = None,
    horizons: tuple[int, ...] = (1, 5, 20),
) -> dict[str, Any]:
    """Compute empirical post-event returns around real filing/macro dates.

    Each event date snaps forward to the first available trading session >= event_date (`t0`).
    Computes `eventDayPct` (`t0` vs `t0 - 1`) and post-event forward returns (`t0 + h` vs `t0`).
    """
    prices = _price_series(df)
    if len(prices) < 5:
        raise ValueError("Insufficient price history for event study")

    bench_prices = _price_series(benchmark_df) if (benchmark_df is not None and not benchmark_df.empty) else None
    dates_index = prices.index
    events_detail: list[dict[str, Any]] = []

    raw_series: dict[str, list[float]] = {"eventDay": [], **{f"post{h}d": [] for h in horizons}}
    excess_series: dict[str, list[float]] = {"eventDay": [], **{f"post{h}d": [] for h in horizons}}

    clean_dates = sorted({str(d).strip()[:10] for d in event_dates if d})
    for ev_str in clean_dates:
        ev_ts = pd.Timestamp(ev_str)
        pos = int(dates_index.searchsorted(ev_ts, side="left"))
        if pos <= 0 or pos >= len(prices):
            continue

        t0_date = dates_index[pos]
        prev_price = float(prices.iloc[pos - 1])
        t0_price = float(prices.iloc[pos])
        ev_day_pct = ((t0_price / prev_price) - 1.0) * 100.0
        raw_series["eventDay"].append(ev_day_pct)

        bench_pos = None
        if bench_prices is not None:
            b_pos = int(bench_prices.index.searchsorted(t0_date, side="left"))
            if 0 < b_pos < len(bench_prices):
                bench_pos = b_pos
                b_ev_pct = ((float(bench_prices.iloc[b_pos]) / float(bench_prices.iloc[b_pos - 1])) - 1.0) * 100.0
                excess_series["eventDay"].append(ev_day_pct - b_ev_pct)

        row_detail: dict[str, Any] = {
            "eventDate": ev_str,
            "tradingDayT0": t0_date.strftime("%Y-%m-%d"),
            "eventDayPct": _safe_float(ev_day_pct, 2),
        }

        for h in horizons:
            key = f"post{h}d"
            if pos + h < len(prices):
                fwd_pct = ((float(prices.iloc[pos + h]) / t0_price) - 1.0) * 100.0
                raw_series[key].append(fwd_pct)
                row_detail[key] = _safe_float(fwd_pct, 2)
                if bench_pos is not None and bench_pos + h < len(bench_prices):
                    b_fwd = ((float(bench_prices.iloc[bench_pos + h]) / float(bench_prices.iloc[bench_pos])) - 1.0) * 100.0
                    ex_pct = fwd_pct - b_fwd
                    excess_series[key].append(ex_pct)
                    row_detail[f"excessPost{h}d"] = _safe_float(ex_pct, 2)

        events_detail.append(row_detail)

    summary = {k: _summarize_horizon(v) for k, v in raw_series.items()}
    excess_summary = {k: _summarize_horizon(v) for k, v in excess_series.items()} if bench_prices is not None else None

    return {
        "symbol": symbol,
        "studyType": "descriptive_post_filing_performance",
        "methodologyNote": (
            "Descriptive historical post-filing return summary only (T0 = first trading session on/after "
            "filing date; close-to-close basis without intraday release timestamps or a multi-factor normal-return model). "
            "Not statistical proof of predictive alpha."
        ),
        "eventsMatched": len(events_detail),
        "horizons": list(horizons),
        "rawReturnSummary": summary,
        "excessReturnSummary": excess_summary,
        "events": events_detail[-15:],
    }


def compute_correlation_matrix(
    frames: dict[str, pd.DataFrame],
    *,
    window_days: int = 60,
) -> dict[str, Any]:
    """Compute pairwise daily return correlation matrix across multiple assets."""
    ret_map: dict[str, pd.Series] = {}
    for sym, df in frames.items():
        s = _price_series(df).pct_change().dropna()
        if len(s) >= 10:
            ret_map[sym] = s

    if len(ret_map) < 2:
        raise ValueError("Need at least 2 assets with valid price history for correlation matrix")

    joined = pd.concat(ret_map, axis=1, join="inner").dropna()
    tail = joined.iloc[-window_days:] if len(joined) > window_days else joined
    corr = tail.corr()

    matrix = {
        row_sym: {col_sym: _safe_float(corr.loc[row_sym, col_sym], 3) for col_sym in corr.columns}
        for row_sym in corr.index
    }
    return {
        "windowDays": len(tail),
        "asOfDate": tail.index[-1].strftime("%Y-%m-%d") if len(tail) else None,
        "matrix": matrix,
    }
