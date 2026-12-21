from typing import Any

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


class LeverConnector(JobSourceConnector):
    """Connector for Lever Postings Public API."""

    source_name = "lever"
    BASE_URL = "https://api.lever.co/v0/postings"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str, company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        url = f"{self.BASE_URL}/{company_identifier}?mode=json"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            jobs_raw = resp.json()

        if not isinstance(jobs_raw, list):
            return []
        resolved_company = company_name or company_identifier.replace("-", " ").title()
        return [self.normalize_job(item, resolved_company, country_hint) for item in jobs_raw]

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("text", "Untitled Role")).strip()
        categories = raw_job.get("categories") or {}
        location_name = categories.get("location")
        commitment = str(categories.get("commitment") or "full_time").lower().replace("-", "_").replace(" ", "_")
        description = strip_html(raw_job.get("descriptionPlain") or raw_job.get("description")) or title

        country, city = infer_country_and_city(location_name, fallback_country=country_hint)
        workplace_type = infer_workplace_type(
            location_name, title, explicit=raw_job.get("workplaceType")
        )
        hosted_url = str(raw_job.get("hostedUrl") or "")
        apply_url = str(raw_job.get("applyUrl") or hosted_url)

        salary = raw_job.get("salaryRange") or {}
        return NormalizedJob(
            title=title,
            company_name=company_name,
            description=description,
            location=location_name,
            country=country,
            city=city,
            salary_min=salary.get("min"),
            salary_max=salary.get("max"),
            salary_currency=salary.get("currency"),
            employment_type=commitment or "full_time",
            workplace_type=workplace_type,
            required_skills=extract_skills_from_text(description),
            source_name=self.source_name,
            source_job_id=str(raw_job.get("id")),
            original_job_url=hosted_url,
            application_url=apply_url,
            published_at=parse_iso_datetime(raw_job.get("createdAt")),
        )
