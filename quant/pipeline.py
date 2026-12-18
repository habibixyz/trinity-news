"""Combined Engine A + B Orchestrator & CLI for TRINITY Quant."""

from __future__ import annotations

import argparse
import json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import pandas as pd

from .filing_extractor import extract_from_pdf, fetch_sec_filings
from .quant_engine import (
    compute_correlation_matrix,
    compute_quant_metrics,
    fetch_intraday_snapshot,
    fetch_ohlcv_history,
    run_event_study,
)


def default_benchmark_for(symbol: str) -> str:
    upper = symbol.upper().strip()
    if upper.endswith((".NS", ".BO")) or upper in {"^NSEI", "^BSESN"}:
        return "^NSEI"
    return "SPY"


def is_us_sec_eligible(symbol: str) -> bool:
    upper = symbol.upper().strip()
    return not (
        upper.startswith("^")
        or upper.endswith((".NS", ".BO"))
        or "=" in upper
        or "-" in upper
    )


def analyze_asset(
    symbol: str,
    *,
    benchmark: str | None = None,
    range_str: str = "2y",
    forms: tuple[str, ...] = ("8-K", "10-Q"),
    filing_limit: int = 16,
    risk_free_annual: float | None = None,
    lite: bool = False,
    export_dir: str | None = None,
) -> dict[str, Any]:
    """Run Engine A + Engine B analysis concurrently (skipping heavy SEC/intraday calls when lite=True)."""
    clean_sym = symbol.upper().strip()
    bench_sym = (benchmark or default_benchmark_for(clean_sym)).upper().strip()
    sec_eligible = (not lite) and is_us_sec_eligible(clean_sym)

    asset_df = None
    bench_df = None
    sec_report = None
    intraday = None

    def _safe_bench():
        try:
            return fetch_ohlcv_history(bench_sym, range_str=range_str)
        except Exception:
            return None

    def _safe_sec():
        try:
            rep = fetch_sec_filings(
                clean_sym,
                forms=forms,
                limit=filing_limit,
                extract_latest=True,
            )
            rep["found"] = bool(rep.get("filings"))
            return rep
        except Exception as exc:
            return {"symbol": clean_sym, "found": False, "error": str(exc)}

    def _safe_intraday():
        try:
            return fetch_intraday_snapshot(clean_sym)
        except Exception:
            return None

    with ThreadPoolExecutor(max_workers=2 if lite else 4) as pool:
        f_asset = pool.submit(fetch_ohlcv_history, clean_sym, range_str=range_str)
        f_bench = pool.submit(_safe_bench) if bench_sym != clean_sym else None
        f_sec = pool.submit(_safe_sec) if sec_eligible else None
        f_intra = pool.submit(_safe_intraday) if not lite else None

        asset_df = f_asset.result()
        bench_df = f_bench.result() if f_bench else None
        sec_report = f_sec.result() if f_sec else None
        intraday = f_intra.result() if f_intra else None

    quant = compute_quant_metrics(
        asset_df,
        symbol=clean_sym,
        benchmark_df=bench_df,
        benchmark_symbol=bench_sym,
        risk_free_annual=risk_free_annual,
    )

    event_study = None
    if sec_report and not sec_report.get("error"):
        filing_dates = [f["filingDate"] for f in sec_report.get("filings", []) if f.get("filingDate")]
        if filing_dates:
            event_study = run_event_study(
                asset_df,
                filing_dates,
                symbol=clean_sym,
                benchmark_df=bench_df,
            )

    result = {
        "engine": "python-fastapi",
        "lite": lite,
        "symbol": clean_sym,
        "benchmark": bench_sym,
        "range": range_str,
        "quant": quant,
        "intraday": intraday,
        "filings": sec_report,
        "eventStudy": event_study,
    }

    if export_dir:
        out_path = Path(export_dir)
        out_path.mkdir(parents=True, exist_ok=True)
        safe_name = clean_sym.replace("^", "").replace("=", "_").replace(".", "_")
        (out_path / f"{safe_name}_report.json").write_text(json.dumps(result, indent=2), encoding="utf-8")

        if event_study and event_study.get("events"):
            pd.DataFrame(event_study["events"]).to_csv(out_path / f"{safe_name}_event_study.csv", index=False)
        facts = (sec_report or {}).get("latestExtracted", {}).get("facts") or []
        if facts:
            pd.DataFrame(facts).to_csv(out_path / f"{safe_name}_filing_facts.csv", index=False)

    return result


def main() -> None:
    parser = argparse.ArgumentParser(description="TRINITY Quant & Primary Filing Extractor CLI")
    sub = parser.add_subparsers(dest="command", required=True)

    p_an = sub.add_parser("analyze", help="Analyze ticker with quant metrics + SEC filings + event study")
    p_an.add_argument("symbol", help="Ticker symbol (e.g. NVDA, AAPL, RELIANCE.NS, ^NSEI)")
    p_an.add_argument("--benchmark", default=None, help="Benchmark ticker (default SPY or ^NSEI)")
    p_an.add_argument("--range", default="2y", help="History lookback (1y, 2y, 5y)")
    p_an.add_argument("--export", default=None, help="Directory to export JSON & CSV tables")

    p_pdf = sub.add_parser("pdf", help="Extract tables and grounded facts from a PDF URL or file")
    p_pdf.add_argument("target", help="Local PDF path or HTTPS PDF URL")

    p_corr = sub.add_parser("corr", help="Compute multi-asset return correlation matrix")
    p_corr.add_argument("symbols", nargs="+", help="2 or more tickers (e.g. SPY ^NSEI GC=F BTC-USD)")
    p_corr.add_argument("--window", type=int, default=60, help="Trailing trading days window")

    args = parser.parse_args()
    if args.command == "analyze":
        out = analyze_asset(
            args.symbol,
            benchmark=args.benchmark,
            range_str=args.range,
            export_dir=args.export,
        )
    elif args.command == "pdf":
        out = extract_from_pdf(args.target)
    else:
        frames = {sym: fetch_ohlcv_history(sym, range_str="1y") for sym in args.symbols}
        out = compute_correlation_matrix(frames, window_days=args.window)

    print(json.dumps(out, indent=2))


if __name__ == "__main__":
    main()
