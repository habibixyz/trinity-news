"""Deterministic unit and integration tests for Engine A + Engine B."""

from __future__ import annotations

from pathlib import Path
import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from quant.api import app
from quant.filing_extractor import (
    _is_safe_public_url,
    extract_facts_from_text,
    extract_from_pdf,
    extract_html_filing,
)
from quant.quant_engine import (
    _session_dates_from_timestamps,
    compute_correlation_matrix,
    compute_quant_metrics,
    run_event_study,
)


def _make_sample_pdf(path: Path, line_text: str) -> None:
    """Create a valid minimal single-page PDF file using pure ASCII PDF structure."""
    stream = f"BT /F1 12 Tf 40 740 Td ({line_text}) Tj ET".encode("latin-1")
    objs = [
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n",
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n",
        b"3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >> endobj\n",
        f"4 0 obj << /Length {len(stream)} >> stream\n".encode("latin-1") + stream + b"\nendstream endobj\n",
        b"5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n",
    ]
    out = bytearray(b"%PDF-1.4\n")
    offsets = []
    for obj in objs:
        offsets.append(len(out))
        out.extend(obj)
    xref_pos = len(out)
    out.extend(f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets:
        out.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    out.extend(
        f"trailer << /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF".encode("latin-1")
    )
    path.write_bytes(bytes(out))


def _make_price_df(returns: list[float], start: str = "2025-01-01", start_price: float = 100.0) -> pd.DataFrame:
    dates = pd.bdate_range(start=start, periods=len(returns) + 1)
    prices = [start_price]
    for r in returns:
        prices.append(prices[-1] * (1.0 + r))
    return pd.DataFrame({"close": prices, "adjclose": prices}, index=dates)


def test_quant_sigma_spike_and_risk_metrics():
    rng = np.random.default_rng(42)
    normal_rets = list(rng.normal(0.0005, 0.01, size=100))
    # Inject extreme +6.5% move on final bar (> 5 sigma over ~1% std)
    df = _make_price_df(normal_rets + [0.065])
    bench_df = _make_price_df(list(np.array(normal_rets) * 0.7 + 0.0002) + [0.015])

    metrics = compute_quant_metrics(df, symbol="TEST", benchmark_df=bench_df, benchmark_symbol="SPY")
    assert metrics["symbol"] == "TEST"
    assert metrics["sigma"]["zScore1d"] >= 3.0
    assert metrics["sigma"]["signalRegime"] == "EXTREME_SIGMA"
    assert metrics["risk"]["maxDrawdownPct"] <= 0.0
    assert metrics["risk"]["sortinoConvention"] == "full_period_target_downside_deviation"
    assert metrics["risk"]["riskFreeAnnualPct"] == 4.5
    assert metrics["risk"]["riskFreeSource"] == "static_currency_benchmark_assumption"
    custom_rf = compute_quant_metrics(df, symbol="TEST", risk_free_annual=0.052)
    assert custom_rf["risk"]["riskFreeAnnualPct"] == 5.2
    assert custom_rf["risk"]["riskFreeSource"] == "user_override"
    assert metrics["sigma"]["percentileBasis"] == "signed_daily_return_percentile"
    assert metrics["benchmarkRelative"]["beta"] is not None
    assert metrics["benchmarkRelative"]["correlationFull"] > 0.5

    # Currency-aware risk-free rate (INR = 6.5%) & exchange-timezone session dates
    inr_metrics = compute_quant_metrics(df, symbol="RELIANCE.NS")
    assert inr_metrics["currency"] == "INR"
    assert inr_metrics["risk"]["riskFreeAnnualPct"] == 6.5
    # 2026-12-17 20:00 UTC is 2026-12-18 01:30 IST in Asia/Kolkata
    ist_dates = _session_dates_from_timestamps([1797537600], "Asia/Kolkata")
    assert ist_dates[0].strftime("%Y-%m-%d") == "2026-12-18"


def test_event_study_weekend_snap_and_excess_returns():
    # 40 business days with predictable drift and a sharp spike on 2025-02-03 (Monday)
    rets = [0.002] * 40
    df = _make_price_df(rets, start="2025-01-06")
    # Inject +5% jump on bar index 20 (Monday 2025-02-03) and flat benchmark
    df.iloc[20:, df.columns.get_loc("close")] *= 1.05
    df.iloc[20:, df.columns.get_loc("adjclose")] *= 1.05
    bench_df = _make_price_df([0.001] * 40, start="2025-01-06")

    # Pass Saturday 2025-02-01 -> must snap forward to Monday 2025-02-03
    study = run_event_study(df, ["2025-02-01"], symbol="TEST", benchmark_df=bench_df, horizons=(1, 5))
    assert study["eventsMatched"] == 1
    ev = study["events"][0]
    assert ev["tradingDayT0"] == "2025-02-03"
    assert ev["eventDayPct"] > 4.0
    assert ev["excessPost1d"] > 0.0


def test_correlation_matrix():
    r = [0.01, -0.005, 0.008, -0.004, 0.012] * 8
    df_a = _make_price_df(r)
    df_b = _make_price_df([x * 2 for x in r])
    df_c = _make_price_df([-x for x in r])
    res = compute_correlation_matrix({"A": df_a, "B": df_b, "C": df_c}, window_days=30)
    assert res["matrix"]["A"]["B"] > 0.99
    assert res["matrix"]["A"]["C"] < -0.99


def test_html_and_pdf_extractors_with_provenance(tmp_path: Path):
    html = """
    <html><body>
      <h2>Item 2.02 - Results of Operations and Financial Condition</h2>
      <p>Quarterly revenue reached $42.5 billion, up 18.4% year over year.</p>
      <table>
        <tr><th>Metric</th><th>Q4 FY26</th><th>YoY</th></tr>
        <tr><td>Revenue</td><td>$42.5B</td><td>+18.4%</td></tr>
      </table>
    </body></html>
    """
    parsed_html = extract_html_filing(html, source_url="https://www.sec.gov/Archives/sample.htm")
    assert parsed_html["items"][0]["item"] == "Item 2.02"
    assert parsed_html["tableCount"] == 1
    assert parsed_html["factCount"] >= 1
    assert parsed_html["facts"][0]["sourceUrl"] == "https://www.sec.gov/Archives/sample.htm"

    pdf_path = tmp_path / "rbi_sample.pdf"
    _make_sample_pdf(pdf_path, "RBI kept the policy repo rate unchanged at 6.25% with CPI inflation at 4.8%.")
    parsed_pdf = extract_from_pdf(str(pdf_path))
    assert parsed_pdf["totalPages"] == 1
    assert parsed_pdf["factCount"] >= 1
    assert parsed_pdf["facts"][0]["page"] == 1
    assert "6.25%" in " ".join(parsed_pdf["facts"][0]["figures"])


def test_ssrf_url_guard_and_facts_filter():
    assert not _is_safe_public_url("http://www.sec.gov/test.pdf")
    assert not _is_safe_public_url("https://localhost/secret.pdf")
    assert not _is_safe_public_url("https://169.254.169.254/latest/meta-data/")
    facts = extract_facts_from_text("Too short. Revenue grew by $1.8 billion or 12.5% in Q3 FY26.", page=3)
    assert len(facts) == 1
    assert facts[0]["page"] == 3


def test_fastapi_health_pdf_and_api_key_auth(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    pdf_path = tmp_path / "api_test.pdf"
    _make_sample_pdf(pdf_path, "Q3 operating margin expanded 210 bps to $1.4 billion in free cash flow.")
    client = TestClient(app)

    assert client.get("/health").json()["status"] == "ok"
    home = client.get("/", headers={"Origin": "http://localhost:5500"})
    assert home.status_code == 200
    assert "text/html" in home.headers.get("content-type", "")
    assert home.headers.get("access-control-allow-origin") == "*"
    assert "TRINITY9 Quant" in home.text and "Analyze Asset" in home.text
    res = client.post("/v1/extract/pdf", json={"target": str(pdf_path)})
    assert res.status_code == 200
    assert res.json()["factCount"] >= 1

    monkeypatch.setenv("TRINITY_QUANT_API_KEYS", "secret-key-123")
    unauth = client.post("/v1/extract/pdf", json={"target": str(pdf_path)})
    assert unauth.status_code == 401
    auth = client.post(
        "/v1/extract/pdf",
        json={"target": str(pdf_path)},
        headers={"X-API-Key": "secret-key-123"},
    )
    assert auth.status_code == 200
