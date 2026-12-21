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


class AshbyConnector(JobSourceConnector):
    """Connector for Ashby Public Job Posting API."""

    source_name = "ashby"
    BASE_URL = "https://api.ashbyhq.com/posting-api/job-board"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str, company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        url = f"{self.BASE_URL}/{company_identifier}"
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            payload = resp.json()

        jobs_raw = payload.get("jobs", [])
        resolved_company = company_name or company_identifier.replace("-", " ").title()
        return [self.normalize_job(item, resolved_company, country_hint) for item in jobs_raw]

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("title", "Untitled Role")).strip()
        location_name = raw_job.get("location")
        description = strip_html(raw_job.get("descriptionPlain") or raw_job.get("descriptionHtml")) or title
        country, city = infer_country_and_city(location_name, fallback_country=country_hint)
        workplace_type = (
            "remote"
            if raw_job.get("isRemote")
            else infer_workplace_type(location_name, title, explicit=raw_job.get("workplaceType"))
        )
        employment_raw = str(raw_job.get("employmentType") or "FullTime").lower()
        emp_map = {
            "fulltime": "full_time",
            "parttime": "part_time",
            "contract": "contract",
            "intern": "internship",
            "internship": "internship",
        }
        employment_type = emp_map.get(employment_raw, "full_time")
        job_url = str(raw_job.get("jobUrl") or "")
        apply_url = str(raw_job.get("applyUrl") or job_url)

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
            source_job_id=str(raw_job.get("id")),
            original_job_url=job_url,
            application_url=apply_url,
            published_at=parse_iso_datetime(raw_job.get("publishedAt")),
        )
