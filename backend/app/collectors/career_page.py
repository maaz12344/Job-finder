import hashlib
import ipaddress
import json
import re
from typing import Any
from urllib.parse import urlparse

import httpx
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.collectors.base import (
    JobSourceConnector,
    NormalizedJob,
    extract_skills_from_text,
    infer_country_and_city,
    infer_workplace_type,
    parse_iso_datetime,
    strip_html,
)

JSON_LD_RE = re.compile(
    r'<script[^>]*type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
    flags=re.IGNORECASE | re.DOTALL,
)


def _validate_public_http_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise ValueError("Career page URL must be a valid http:// or https:// URL.")
    host = (parsed.hostname or "").lower()
    if host in {"localhost", "127.0.0.1", "0.0.0.0", "::1"} or host.endswith(".local"):
        raise ValueError("Local or internal URLs are not allowed.")
    try:
        ip = ipaddress.ip_address(host)
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise ValueError("Private IP targets are not allowed.")
    except ValueError:
        pass
    return raw_url.strip()


def _flatten_job_postings(payload: Any) -> list[dict[str, Any]]:
    postings: list[dict[str, Any]] = []
    if isinstance(payload, list):
        for item in payload:
            postings.extend(_flatten_job_postings(item))
    elif isinstance(payload, dict):
        typ = payload.get("@type")
        types = typ if isinstance(typ, list) else [typ]
        if any(isinstance(t, str) and t.lower() == "jobposting" for t in types):
            postings.append(payload)
        if "@graph" in payload:
            postings.extend(_flatten_job_postings(payload["@graph"]))
    return postings


class CareerPageConnector(JobSourceConnector):
    """Connector that extracts schema.org/JobPosting JSON-LD from permitted company career websites."""

    source_name = "career_page"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str, company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        url = _validate_public_http_url(company_identifier)
        async with httpx.AsyncClient(
            timeout=20.0,
            follow_redirects=True,
            headers={"User-Agent": "GlobalHireAI-Bot/1.0 (+https://globalhire.ai)"},
        ) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            html_body = resp.text

        raw_postings: list[dict[str, Any]] = []
        for match in JSON_LD_RE.findall(html_body):
            try:
                parsed = json.loads(match.strip())
                raw_postings.extend(_flatten_job_postings(parsed))
            except json.JSONDecodeError:
                continue

        resolved_company = company_name or urlparse(url).hostname or "Employer"
        results: list[NormalizedJob] = []
        for item in raw_postings:
            if not item.get("url"):
                item = {**item, "url": url}
            results.append(self.normalize_job(item, resolved_company, country_hint))
        return results

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("title") or "Untitled Role").strip()
        description = strip_html(raw_job.get("description")) or title

        loc_raw = raw_job.get("jobLocation")
        if isinstance(loc_raw, list) and loc_raw:
            loc_raw = loc_raw[0]
        location_name: str | None = None
        if isinstance(loc_raw, dict):
            addr = loc_raw.get("address") or {}
            if isinstance(addr, dict):
                parts = [
                    addr.get("addressLocality"),
                    addr.get("addressRegion"),
                    addr.get("addressCountry"),
                ]
                location_name = ", ".join(str(p) for p in parts if p) or None
            elif isinstance(addr, str):
                location_name = addr

        if str(raw_job.get("jobLocationType") or "").upper() == "TELECOMMUTE":
            workplace_type = "remote"
            location_name = location_name or "Remote"
        else:
            workplace_type = infer_workplace_type(location_name, title)

        country, city = infer_country_and_city(location_name, fallback_country=country_hint)
        job_url = str(raw_job.get("url") or raw_job.get("sameAs") or "")
        ext_id = str(
            raw_job.get("identifier", {}).get("value")
            if isinstance(raw_job.get("identifier"), dict)
            else raw_job.get("identifier")
            or hashlib.sha256(f"{company_name}|{title}|{job_url}".encode()).hexdigest()[:16]
        )

        emp_raw = str(raw_job.get("employmentType") or "FULL_TIME").lower().replace("-", "_")
        emp_map = {
            "full_time": "full_time",
            "part_time": "part_time",
            "contractor": "contract",
            "contract": "contract",
            "intern": "internship",
            "internship": "internship",
        }
        employment_type = emp_map.get(emp_raw, "full_time")

        return NormalizedJob(
            title=title,
            company_name=company_name,
            description=description,
            location=location_name,
            country=country,
            city=city,
            employment_type=employment_type,
            workplace_type=workplace_type,
            required_skills=extract_skills_from_text(description),
            source_name=self.source_name,
            source_job_id=ext_id,
            original_job_url=job_url,
            application_url=job_url,
            published_at=parse_iso_datetime(raw_job.get("datePosted")),
            last_updated_at=parse_iso_datetime(raw_job.get("validThrough")),
        )
