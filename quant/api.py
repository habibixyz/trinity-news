"""FastAPI service exposing TRINITY Quant & Primary Filing Extraction APIs."""

from __future__ import annotations

import os
from fastapi import Depends, FastAPI, Header, HTTPException, Query, Response
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from pydantic import BaseModel, Field

from .filing_extractor import extract_from_pdf, fetch_sec_filings
from .pipeline import analyze_asset, default_benchmark_for
from .quant_engine import (
    compute_correlation_matrix,
    compute_quant_metrics,
    fetch_intraday_snapshot,
    fetch_ohlcv_history,
    run_event_study,
    search_symbols,
)
from .web_ui import render_quant_home_html

app = FastAPI(
    title="TRINITY Quant & Filing Extractor API",
    version="1.0.0",
    description="Deterministic SEC/PDF filing extraction paired with statistical quant & event-study analytics.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


def _require_api_key(x_api_key: str | None = Header(default=None, alias="X-API-Key")) -> None:
    """Enforce X-API-Key only when TRINITY_QUANT_API_KEYS is configured."""
    raw = os.environ.get("TRINITY_QUANT_API_KEYS", "").strip()
    if not raw:
        return
    allowed = {k.strip() for k in raw.split(",") if k.strip()}
    if not x_api_key or x_api_key not in allowed:
        raise HTTPException(status_code=401, detail="Valid X-API-Key header required")


class PdfExtractRequest(BaseModel):
    target: str = Field(..., min_length=3, description="HTTPS PDF URL or local PDF path")


class EventStudyRequest(BaseModel):
    symbol: str = Field(..., min_length=1)
    event_dates: list[str] = Field(..., min_length=1)
    benchmark: str | None = None
    range_str: str = "2y"


@app.get("/", response_class=HTMLResponse, include_in_schema=False)
def home_ui() -> HTMLResponse:
    return HTMLResponse(content=render_quant_home_html())


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "service": "trinity-quant"}


@app.get("/v1/search", dependencies=[Depends(_require_api_key)])
def get_symbol_search(
    q: str = Query(..., min_length=1, max_length=60),
    limit: int = Query(default=10, ge=1, le=15),
) -> dict:
    try:
        return {"query": q, "quotes": search_symbols(q, limit=limit)}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/quant/metrics", dependencies=[Depends(_require_api_key)])
def get_quant_metrics(
    symbol: str = Query(..., min_length=1),
    benchmark: str | None = Query(default=None),
    range_str: str = Query(default="2y", pattern="^(6mo|1y|2y|5y)$"),
    rf_pct: float | None = Query(default=None, ge=0.0, le=25.0),
) -> dict:
    try:
        clean_sym = symbol.upper().strip()
        bench_sym = (benchmark or default_benchmark_for(clean_sym)).upper().strip()
        df = fetch_ohlcv_history(clean_sym, range_str=range_str)
        bench_df = fetch_ohlcv_history(bench_sym, range_str=range_str) if bench_sym != clean_sym else None
        return compute_quant_metrics(
            df,
            symbol=clean_sym,
            benchmark_df=bench_df,
            benchmark_symbol=bench_sym,
            risk_free_annual=(rf_pct / 100.0) if rf_pct is not None else None,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/quote/{symbol}", dependencies=[Depends(_require_api_key)])
def get_quote_snapshot(symbol: str, response: Response) -> dict:
    response.headers["Cache-Control"] = "no-store"
    try:
        clean_sym = symbol.upper().strip()
        snap = fetch_intraday_snapshot(clean_sym)
        if not snap:
            raise HTTPException(status_code=404, detail=f"No intraday quote snapshot for {clean_sym}")
        return {"symbol": clean_sym, "intraday": snap}
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/quant/correlation", dependencies=[Depends(_require_api_key)])
def get_correlation(
    symbols: str = Query(..., description="Comma-separated symbols e.g. SPY,^NSEI,GC=F,BTC-USD"),
    window: int = Query(default=60, ge=15, le=252),
) -> dict:
    sym_list = [s.strip().upper() for s in symbols.split(",") if s.strip()]
    if len(sym_list) < 2 or len(sym_list) > 10:
        raise HTTPException(status_code=400, detail="Provide between 2 and 10 symbols")
    try:
        frames = {s: fetch_ohlcv_history(s, range_str="1y") for s in sym_list}
        return compute_correlation_matrix(frames, window_days=window)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/extract/sec", dependencies=[Depends(_require_api_key)])
def get_sec_filings(
    symbol: str = Query(..., min_length=1),
    forms: str = Query(default="8-K,10-Q"),
    limit: int = Query(default=10, ge=1, le=25),
) -> dict:
    form_tuple = tuple(f.strip().upper() for f in forms.split(",") if f.strip())
    try:
        return fetch_sec_filings(symbol, forms=form_tuple, limit=limit, extract_latest=True)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/v1/extract/pdf", dependencies=[Depends(_require_api_key)])
def post_extract_pdf(payload: PdfExtractRequest) -> dict:
    try:
        return extract_from_pdf(payload.target)
    except (ValueError, FileNotFoundError) as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/v1/quant/event-study", dependencies=[Depends(_require_api_key)])
def post_event_study(payload: EventStudyRequest) -> dict:
    try:
        clean_sym = payload.symbol.upper().strip()
        df = fetch_ohlcv_history(clean_sym, range_str=payload.range_str)
        bench_sym = payload.benchmark.upper().strip() if payload.benchmark else None
        bench_df = fetch_ohlcv_history(bench_sym, range_str=payload.range_str) if bench_sym else None
        return run_event_study(df, payload.event_dates, symbol=clean_sym, benchmark_df=bench_df)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/v1/analyze/{symbol}", dependencies=[Depends(_require_api_key)])
def get_full_analysis(
    symbol: str,
    benchmark: str | None = Query(default=None),
    range_str: str = Query(default="2y", pattern="^(6mo|1y|2y|5y)$"),
    rf_pct: float | None = Query(default=None, ge=0.0, le=25.0),
    lite: bool = Query(default=False),
) -> dict:
    try:
        return analyze_asset(
            symbol,
            benchmark=benchmark,
            range_str=range_str,
            risk_free_annual=(rf_pct / 100.0) if rf_pct is not None else None,
            lite=lite,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
