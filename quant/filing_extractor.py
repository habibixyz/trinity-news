"""Engine A: Deterministic Primary Filing, SEC EDGAR, and PDF Table Extractor.

Every extracted figure retains page/section provenance and source sentence context.
No LLM is required or allowed to invent numbers.
"""

from __future__ import annotations

import io
import ipaddress
import re
import socket
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

import httpx
import pdfplumber
from bs4 import BeautifulSoup

SEC_USER_AGENT = "TrinityQuantEngine/1.0 (https://www.trinity9.online; tanizcoldz@gmail.com)"
DEFAULT_HEADERS = {"User-Agent": "TrinityQuantEngine/1.0 (+https://www.trinity9.online)"}
MAX_DOWNLOAD_BYTES = 15 * 1024 * 1024

_SEC_TICKER_CACHE: dict[str, dict[str, str]] | None = None

_METRIC_SENTENCE_RE = re.compile(
    r"(?:"
    r"(?:USD|\$|₹|Rs\.?|EUR|€|£)\s*\d[\d,]*(?:\.\d+)?(?:\s*(?:billion|million|trillion|crore|lakh|bn|mn|k))?"
    r"|\b\d+(?:\.\d+)?\s*(?:%|percent|basis points|bps)"
    r"|\b(?:EPS|revenue|net income|operating income|margin|guidance|repo rate|CPI|GDP|dividend|capex|EBITDA)\b[^.\n]{0,80}\d"
    r")",
    re.IGNORECASE,
)

_SEC_ITEM_RE = re.compile(r"\bItem\s+(\d+\.\d{2})\b(?:\s*[:.\-–—]?\s*([^\n.;]{3,90}))?", re.IGNORECASE)


def _is_safe_public_url(url: str) -> bool:
    """Block non-HTTPS schemes, localhost, and private/link-local IP ranges (SSRF guard)."""
    try:
        parsed = urlparse(url)
        if parsed.scheme != "https" or not parsed.hostname:
            return False
        host = parsed.hostname.lower()
        if host in {"localhost", "127.0.0.1", "::1"} or host.endswith(".local"):
            return False
        for _, _, _, _, sockaddr in socket.getaddrinfo(host, None):
            ip = ipaddress.ip_address(sockaddr[0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False
        return True
    except OSError:
        return False


def _clean_whitespace(text: str) -> str:
    return re.sub(r"\s+", " ", text or "").strip()


def extract_facts_from_text(
    text: str,
    *,
    page: int | None = None,
    source_url: str | None = None,
    max_facts: int = 30,
) -> list[dict[str, Any]]:
    """Extract numeric/financial sentences with exact figure matches and provenance."""
    if not text:
        return []

    sentences = re.split(r"(?<=[.!?])\s+|\n+", text)
    facts: list[dict[str, Any]] = []
    seen: set[str] = set()

    for raw_sentence in sentences:
        sentence = _clean_whitespace(raw_sentence)
        if len(sentence) < 18 or len(sentence) > 360:
            continue
        matches = _METRIC_SENTENCE_RE.findall(sentence)
        if not matches:
            continue
        key = sentence[:90].lower()
        if key in seen:
            continue
        seen.add(key)

        numeric_tokens = re.findall(
            r"(?:USD|\$|₹|Rs\.?)?\s*[+-]?\d[\d,]*(?:\.\d+)?(?:\s*(?:%|percent|bps|basis points|billion|million|trillion|crore|lakh|bn|mn))?",
            sentence,
            re.IGNORECASE,
        )
        cleaned_nums = [_clean_whitespace(tok) for tok in numeric_tokens if re.search(r"\d", tok)]
        facts.append({
            "page": page,
            "figures": cleaned_nums[:6],
            "context": sentence,
            "sourceUrl": source_url,
        })
        if len(facts) >= max_facts:
            break
    return facts


def extract_pdf_bytes(
    pdf_bytes: bytes,
    *,
    source_label: str = "local.pdf",
    max_pages: int = 25,
    max_tables: int = 20,
) -> dict[str, Any]:
    """Parse PDF bytes into cleaned page text, structured tables, and grounded facts."""
    pages_summary: list[dict[str, Any]] = []
    extracted_tables: list[dict[str, Any]] = []
    all_facts: list[dict[str, Any]] = []
    full_text_parts: list[str] = []

    with pdfplumber.open(io.BytesIO(pdf_bytes)) as pdf:
        total_pages = len(pdf.pages)
        for idx, page in enumerate(pdf.pages[:max_pages], start=1):
            page_text = page.extract_text() or ""
            full_text_parts.append(page_text)
            pages_summary.append({
                "page": idx,
                "charCount": len(page_text),
                "preview": _clean_whitespace(page_text)[:280],
            })

            for fact in extract_facts_from_text(page_text, page=idx, source_url=source_label, max_facts=8):
                all_facts.append(fact)

            if len(extracted_tables) < max_tables:
                for t_idx, raw_table in enumerate(page.extract_tables() or []):
                    rows = [
                        [_clean_whitespace(cell or "") for cell in row]
                        for row in raw_table
                        if row and any((cell or "").strip() for cell in row)
                    ]
                    if len(rows) < 2:
                        continue
                    extracted_tables.append({
                        "page": idx,
                        "tableIndex": t_idx,
                        "headers": rows[0],
                        "rows": rows[1:26],
                        "rowCount": len(rows) - 1,
                    })
                    if len(extracted_tables) >= max_tables:
                        break

    combined_text = "\n".join(full_text_parts)
    return {
        "source": source_label,
        "format": "pdf",
        "totalPages": total_pages,
        "scannedPages": min(total_pages, max_pages),
        "tableCount": len(extracted_tables),
        "tables": extracted_tables,
        "factCount": len(all_facts),
        "facts": all_facts[:40],
        "pages": pages_summary,
        "textLength": len(combined_text),
    }


def extract_from_pdf(target: str, *, timeout_sec: float = 15.0) -> dict[str, Any]:
    """Extract tables and grounded facts from a local PDF file path or public HTTPS PDF URL."""
    if target.lower().startswith(("http://", "https://")):
        if not _is_safe_public_url(target):
            raise ValueError(f"Blocked unsafe or non-HTTPS URL: {target}")
        with httpx.Client(timeout=timeout_sec, follow_redirects=False, headers=DEFAULT_HEADERS) as client:
            resp = client.get(target)
            resp.raise_for_status()
            if len(resp.content) > MAX_DOWNLOAD_BYTES:
                raise ValueError("PDF exceeds 15 MB safety limit")
            return extract_pdf_bytes(resp.content, source_label=target)

    path = Path(target)
    if not path.is_file():
        raise FileNotFoundError(f"PDF file not found: {target}")
    data = path.read_bytes()
    if len(data) > MAX_DOWNLOAD_BYTES:
        raise ValueError("PDF exceeds 15 MB safety limit")
    return extract_pdf_bytes(data, source_label=str(path))


def extract_html_filing(html: str, *, source_url: str | None = None, max_tables: int = 12) -> dict[str, Any]:
    """Extract SEC items, clean tables, and numeric facts from an HTML filing (e.g. 8-K/10-Q)."""
    soup = BeautifulSoup(html or "", "html.parser")
    for tag in soup(["script", "style", "noscript"]):
        tag.decompose()

    text = soup.get_text("\n")
    items_found: list[dict[str, str]] = []
    seen_items: set[str] = set()
    for match in _SEC_ITEM_RE.finditer(text):
        item_code = match.group(1)
        if item_code in seen_items:
            continue
        seen_items.add(item_code)
        items_found.append({
            "item": f"Item {item_code}",
            "title": _clean_whitespace(match.group(2) or ""),
        })

    tables: list[dict[str, Any]] = []
    for t_idx, table in enumerate(soup.find_all("table")):
        if len(tables) >= max_tables:
            break
        rows: list[list[str]] = []
        for tr in table.find_all("tr")[:30]:
            cells = [_clean_whitespace(td.get_text(" ")) for td in tr.find_all(["th", "td"])]
            cells = [c for c in cells if c]
            if cells:
                rows.append(cells)
        if len(rows) >= 2 and any(any(ch.isdigit() for ch in cell) for row in rows for cell in row):
            tables.append({
                "tableIndex": t_idx,
                "headers": rows[0][:10],
                "rows": [r[:10] for r in rows[1:20]],
                "rowCount": len(rows) - 1,
            })

    facts = extract_facts_from_text(text, page=1, source_url=source_url, max_facts=35)
    return {
        "source": source_url,
        "format": "html",
        "items": items_found[:15],
        "tableCount": len(tables),
        "tables": tables,
        "factCount": len(facts),
        "facts": facts,
        "textLength": len(text),
    }


def _load_sec_ticker_map(client: httpx.Client) -> dict[str, dict[str, str]]:
    global _SEC_TICKER_CACHE
    if _SEC_TICKER_CACHE is not None:
        return _SEC_TICKER_CACHE

    resp = client.get("https://www.sec.gov/files/company_tickers.json")
    resp.raise_for_status()
    raw = resp.json()
    mapping: dict[str, dict[str, str]] = {}
    for entry in raw.values():
        ticker = str(entry.get("ticker", "")).upper().strip()
        if not ticker:
            continue
        mapping[ticker] = {
            "cik": str(entry["cik_str"]).zfill(10),
            "title": str(entry.get("title", ticker)),
        }
    _SEC_TICKER_CACHE = mapping
    return mapping


def fetch_sec_filings(
    symbol: str,
    *,
    forms: tuple[str, ...] = ("8-K", "10-Q", "10-K"),
    limit: int = 12,
    extract_latest: bool = True,
    timeout_sec: float = 15.0,
) -> dict[str, Any]:
    """Fetch real SEC EDGAR filings for a US ticker and optionally parse the newest filing."""
    clean_sym = symbol.upper().strip()
    allowed_forms = {f.upper() for f in forms}

    with httpx.Client(timeout=timeout_sec, headers={"User-Agent": SEC_USER_AGENT}) as client:
        ticker_map = _load_sec_ticker_map(client)
        info = ticker_map.get(clean_sym)
        if not info:
            raise ValueError(f"SEC EDGAR ticker not found: {clean_sym}")

        cik = info["cik"]
        sub_url = f"https://data.sec.gov/submissions/CIK{cik}.json"
        sub_resp = client.get(sub_url)
        sub_resp.raise_for_status()
        sub_data = sub_resp.json()

        recent = sub_data.get("filings", {}).get("recent", {})
        form_list = recent.get("form", [])
        date_list = recent.get("filingDate", [])
        acc_list = recent.get("accessionNumber", [])
        doc_list = recent.get("primaryDocument", [])
        desc_list = recent.get("primaryDocDescription", [])

        filings: list[dict[str, Any]] = []
        cik_num = str(int(cik))
        for i, form in enumerate(form_list):
            if str(form).upper() not in allowed_forms:
                continue
            acc_raw = acc_list[i]
            acc_nodash = acc_raw.replace("-", "")
            doc_name = doc_list[i]
            doc_url = f"https://www.sec.gov/Archives/edgar/data/{cik_num}/{acc_nodash}/{doc_name}"
            filings.append({
                "form": form,
                "filingDate": date_list[i],
                "accessionNumber": acc_raw,
                "description": desc_list[i] if i < len(desc_list) else "",
                "documentUrl": doc_url,
            })
            if len(filings) >= limit:
                break

        latest_extracted = None
        if extract_latest and filings:
            top = filings[0]
            try:
                doc_resp = client.get(top["documentUrl"])
                doc_resp.raise_for_status()
                content = doc_resp.content[:MAX_DOWNLOAD_BYTES]
                if top["documentUrl"].lower().endswith(".pdf"):
                    latest_extracted = extract_pdf_bytes(content, source_label=top["documentUrl"])
                else:
                    latest_extracted = extract_html_filing(
                        content.decode("utf-8", errors="ignore"),
                        source_url=top["documentUrl"],
                    )
            except Exception as exc:
                latest_extracted = {"source": top["documentUrl"], "error": str(exc)}

        return {
            "symbol": clean_sym,
            "companyName": sub_data.get("name") or info["title"],
            "cik": cik,
            "sicDescription": sub_data.get("sicDescription", ""),
            "filingCount": len(filings),
            "filings": filings,
            "latestExtracted": latest_extracted,
        }
