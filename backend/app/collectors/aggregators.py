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
from app.core.config import get_settings

ADZUNA_COUNTRY_NAMES: dict[str, tuple[str, str]] = {
    "in": ("India", "INR"),
    "us": ("United States", "USD"),
    "gb": ("United Kingdom", "GBP"),
    "ca": ("Canada", "CAD"),
    "de": ("Germany", "EUR"),
    "nl": ("Netherlands", "EUR"),
    "au": ("Australia", "AUD"),
    "sg": ("Singapore", "SGD"),
}


class RemotiveConnector(JobSourceConnector):
    """Connector for Remotive Free Public Remote Jobs API (https://remotive.com/api/remote-jobs)."""

    source_name = "remotive"
    BASE_URL = "https://remotive.com/api/remote-jobs"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str = "software-dev", company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        params = {"limit": "40"}
        if company_identifier and company_identifier != "all":
            params["category"] = company_identifier
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(self.BASE_URL, params=params)
            resp.raise_for_status()
            payload = resp.json()

        jobs_raw = payload.get("jobs", [])[:40]
        return [self.normalize_job(item, "", country_hint) for item in jobs_raw]

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("title", "Untitled Remote Role")).strip()
        resolved_company = str(raw_job.get("company_name") or company_name or "Remote Employer").strip()
        location_name = str(raw_job.get("candidate_required_location") or "Worldwide Remote").strip()
        description = strip_html(raw_job.get("description")) or title
        country, city = infer_country_and_city(location_name, fallback_country=country_hint or "Worldwide Remote")
        if any(tok in location_name.lower() for tok in ("worldwide", "anywhere", "global")):
            country = "Worldwide Remote"

        emp_raw = str(raw_job.get("job_type") or "full_time").lower()
        emp_type = "contract" if "contract" in emp_raw else "part_time" if "part" in emp_raw else "full_time"
        url = str(raw_job.get("url") or "")
        tags = [str(t) for t in (raw_job.get("tags") or []) if t]
        skills = list(dict.fromkeys([*extract_skills_from_text(description), *tags[:6]]))[:8]

        return NormalizedJob(
            title=title,
            company_name=resolved_company,
            description=description[:4000],
            location=location_name,
            country=country,
            city=city,
            employment_type=emp_type,
            workplace_type="remote",
            required_skills=skills,
            source_name=self.source_name,
            source_job_id=str(raw_job.get("id")),
            original_job_url=url,
            application_url=url,
            published_at=parse_iso_datetime(raw_job.get("publication_date")),
        )


class ArbeitnowConnector(JobSourceConnector):
    """Connector for Arbeitnow Free Job Board API (https://www.arbeitnow.com/api/job-board-api)."""

    source_name = "arbeitnow"
    BASE_URL = "https://www.arbeitnow.com/api/job-board-api"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str = "all", company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(self.BASE_URL)
            resp.raise_for_status()
            payload = resp.json()

        jobs_raw = payload.get("data", [])[:40]
        return [self.normalize_job(item, "", country_hint) for item in jobs_raw]

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("title", "Untitled Role")).strip()
        resolved_company = str(raw_job.get("company_name") or company_name or "Employer").strip()
        location_name = str(raw_job.get("location") or "Europe").strip()
        description = strip_html(raw_job.get("description")) or title
        is_remote = bool(raw_job.get("remote"))
        country, city = infer_country_and_city(
            location_name, fallback_country=country_hint or ("Worldwide Remote" if is_remote else "Germany")
        )
        workplace_type = "remote" if is_remote else infer_workplace_type(location_name, title)
        url = str(raw_job.get("url") or "")
        tags = [str(t) for t in (raw_job.get("tags") or []) if t]
        skills = list(dict.fromkeys([*extract_skills_from_text(description), *tags[:5]]))[:8]

        return NormalizedJob(
            title=title,
            company_name=resolved_company,
            description=description[:4000],
            location=location_name,
            country=country,
            city=city,
            employment_type="full_time",
            workplace_type=workplace_type,
            required_skills=skills,
            source_name=self.source_name,
            source_job_id=str(raw_job.get("slug") or url),
            original_job_url=url,
            application_url=url,
            published_at=parse_iso_datetime(raw_job.get("created_at")),
        )


class HimalayasConnector(JobSourceConnector):
    """Connector for Himalayas Free Remote Jobs API (https://himalayas.app/jobs/api)."""

    source_name = "himalayas"
    BASE_URL = "https://himalayas.app/jobs/api"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str = "all", company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(self.BASE_URL, params={"limit": "30"})
            resp.raise_for_status()
            payload = resp.json()

        jobs_raw = payload.get("jobs", [])[:30]
        return [self.normalize_job(item, "", country_hint) for item in jobs_raw]

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = str(raw_job.get("title", "Untitled Remote Role")).strip()
        resolved_company = str(raw_job.get("companyName") or company_name or "Remote Company").strip()
        loc_list = raw_job.get("locationRestrictions") or []
        location_name = ", ".join(str(x) for x in loc_list[:3]) if isinstance(loc_list, list) and loc_list else "Worldwide Remote"
        description = strip_html(raw_job.get("description") or raw_job.get("excerpt")) or title
        country, city = infer_country_and_city(location_name, fallback_country=country_hint or "Worldwide Remote")
        if location_name == "Worldwide Remote":
            country = "Worldwide Remote"
        url = str(raw_job.get("applicationLink") or raw_job.get("guid") or "")
        skills = extract_skills_from_text(description)[:8]

        return NormalizedJob(
            title=title,
            company_name=resolved_company,
            description=description[:4000],
            location=location_name,
            country=country,
            city=city,
            salary_min=raw_job.get("minSalary"),
            salary_max=raw_job.get("maxSalary"),
            salary_currency=raw_job.get("currency"),
            employment_type="full_time",
            workplace_type="remote",
            required_skills=skills,
            source_name=self.source_name,
            source_job_id=str(raw_job.get("guid") or url),
            original_job_url=url,
            application_url=url,
            published_at=parse_iso_datetime(raw_job.get("pubDate")),
        )


class AdzunaConnector(JobSourceConnector):
    """Connector for Adzuna Jobs API (supports India 'in', US 'us', UK 'gb', etc.)."""

    source_name = "adzuna"
    BASE_URL = "https://api.adzuna.com/v1/api/jobs"

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=2),
        reraise=True,
    )
    async def fetch_jobs(
        self, company_identifier: str = "in", company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        settings = get_settings()
        if not settings.ADZUNA_APP_ID or not settings.ADZUNA_APP_KEY:
            raise ValueError(
                "ADZUNA_APP_ID and ADZUNA_APP_KEY must be set in .env to sync Adzuna jobs."
            )

        country_code = (company_identifier or "in").strip().lower()
        if country_code == "uk":
            country_code = "gb"
        if country_code not in ADZUNA_COUNTRY_NAMES:
            country_code = "in"

        url = f"{self.BASE_URL}/{country_code}/search/1"
        params = {
            "app_id": settings.ADZUNA_APP_ID,
            "app_key": settings.ADZUNA_APP_KEY,
            "results_per_page": "30",
            "what": "software engineer developer",
            "content-type": "application/json",
        }
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.get(url, params=params)
            resp.raise_for_status()
            payload = resp.json()

        default_country, default_currency = ADZUNA_COUNTRY_NAMES[country_code]
        jobs_raw = payload.get("results", [])[:30]
        normalized: list[NormalizedJob] = []
        for item in jobs_raw:
            job = self.normalize_job(item, "", country_hint or default_country)
            if not job.salary_currency:
                job.salary_currency = default_currency
            normalized.append(job)
        return normalized

    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        title = strip_html(str(raw_job.get("title") or "Open Role"))
        comp_obj = raw_job.get("company") or {}
        resolved_company = str(comp_obj.get("display_name") or company_name or "Employer").strip()
        loc_obj = raw_job.get("location") or {}
        location_name = str(loc_obj.get("display_name") or country_hint or "India").strip()
        description = strip_html(raw_job.get("description")) or title
        country, city = infer_country_and_city(location_name, fallback_country=country_hint)
        url = str(raw_job.get("redirect_url") or "")
        sal_min = raw_job.get("salary_min")
        sal_max = raw_job.get("salary_max")

        return NormalizedJob(
            title=title,
            company_name=resolved_company,
            description=description[:4000],
            location=location_name,
            country=country,
            city=city,
            salary_min=int(sal_min) if isinstance(sal_min, (int, float)) else None,
            salary_max=int(sal_max) if isinstance(sal_max, (int, float)) else None,
            salary_currency=None,
            employment_type="contract" if raw_job.get("contract_type") == "contract" else "full_time",
            workplace_type=infer_workplace_type(location_name, title),
            required_skills=extract_skills_from_text(description),
            source_name=self.source_name,
            source_job_id=str(raw_job.get("id") or url),
            original_job_url=url,
            application_url=url,
            published_at=parse_iso_datetime(raw_job.get("created")),
        )
