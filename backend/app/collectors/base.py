from abc import ABC, abstractmethod
from datetime import datetime, timezone
import hashlib
import html
import re
from typing import Any

from pydantic import BaseModel, Field


COMMON_TECH_SKILLS = [
    "MERN", "MEAN", "MongoDB", "Express.js", "Python", "TypeScript", "JavaScript",
    "React", "Next.js", "Redux", "Angular", "Vue.js", "NestJS", "HTML", "CSS",
    "Tailwind CSS", "FastAPI", "Django", "Flask", "Node.js", "Go", "Java",
    "Spring Boot", "PostgreSQL", "MySQL", "Redis", "Docker", "Kubernetes",
    "AWS", "GCP", "Azure", "Terraform", "GraphQL", "REST APIs", "Microservices",
    "SQL", "PyTorch", "TensorFlow", "LangChain", "Ollama", "Playwright", "CI/CD", "Git",
]

COUNTRY_ALIASES: dict[str, str] = {
    "india": "India",
    "bengaluru": "India",
    "bangalore": "India",
    "hyderabad": "India",
    "mumbai": "India",
    "pune": "India",
    "delhi": "India",
    "noida": "India",
    "gurugram": "India",
    "gurgaon": "India",
    "chennai": "India",
    "kolkata": "India",
    "united states": "United States",
    "usa": "United States",
    "u.s.": "United States",
    "san francisco": "United States",
    "new york": "United States",
    "seattle": "United States",
    "austin": "United States",
    "united kingdom": "United Kingdom",
    "uk": "United Kingdom",
    "london": "United Kingdom",
    "canada": "Canada",
    "toronto": "Canada",
    "vancouver": "Canada",
    "germany": "Germany",
    "berlin": "Germany",
    "munich": "Germany",
    "netherlands": "Netherlands",
    "amsterdam": "Netherlands",
    "australia": "Australia",
    "sydney": "Australia",
    "melbourne": "Australia",
    "singapore": "Singapore",
    "uae": "UAE",
    "dubai": "UAE",
    "abu dhabi": "UAE",
}


class NormalizedJob(BaseModel):
    """Standardized job listing schema produced by all connectors."""

    title: str
    company_name: str
    description: str
    location: str | None = None
    country: str | None = None
    city: str | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str | None = None
    employment_type: str = "full_time"
    workplace_type: str = "on_site"
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    experience_min_years: float | None = None
    experience_max_years: float | None = None
    education_requirements: str | None = None
    visa_sponsorship: bool | None = None
    source_name: str
    source_job_id: str
    original_job_url: str
    application_url: str
    published_at: datetime | None = None
    last_updated_at: datetime | None = None


def strip_html(raw_html: str | None) -> str:
    if not raw_html:
        return ""
    unescaped = html.unescape(raw_html)
    text = re.sub(r"<[^>]+>", " ", unescaped)
    return re.sub(r"\s+", " ", text).strip()


def infer_country_and_city(location_str: str | None, fallback_country: str | None = None) -> tuple[str | None, str | None]:
    if not location_str:
        return fallback_country, None
    lower = location_str.lower()
    detected_country = fallback_country
    for key, country_name in COUNTRY_ALIASES.items():
        if key in lower:
            detected_country = country_name
            break
    first_part = location_str.split(",")[0].strip()
    city = first_part if first_part and first_part.lower() not in {"remote", "worldwide", "global"} else None
    return detected_country, city


def infer_workplace_type(location_str: str | None, title: str = "", explicit: str | None = None) -> str:
    if explicit:
        norm = explicit.lower().replace("-", "_")
        if norm in {"remote", "hybrid", "on_site", "onsite"}:
            return "on_site" if norm == "onsite" else norm
    combined = f"{location_str or ''} {title}".lower()
    if "remote" in combined:
        return "remote"
    if "hybrid" in combined:
        return "hybrid"
    return "on_site"


def extract_skills_from_text(description: str) -> list[str]:
    found: list[str] = []
    for skill in COMMON_TECH_SKILLS:
        pattern = r"(?<!\w)" + re.escape(skill) + r"(?!\w)"
        if re.search(pattern, description, flags=re.IGNORECASE):
            found.append(skill)
    if re.search(r"(?<!\w)mern(?!\w)", description, flags=re.IGNORECASE):
        for part in ("MongoDB", "Express.js", "React", "Node.js"):
            if part not in found:
                found.append(part)
    return found


def compute_dedup_hash(company_name: str, title: str, location: str | None) -> str:
    norm_company = re.sub(r"\s+", " ", company_name.strip().lower())
    norm_title = re.sub(r"\s+", " ", title.strip().lower())
    norm_loc = re.sub(r"\s+", " ", (location or "").strip().lower())
    raw = f"{norm_company}|{norm_title}|{norm_loc}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def parse_iso_datetime(value: str | int | float | None) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, (int, float)):
        # Lever uses epoch milliseconds
        ts = value / 1000.0 if value > 1e12 else float(value)
        return datetime.fromtimestamp(ts, tz=timezone.utc)
    try:
        dt = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
        return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)
    except ValueError:
        return None


class JobSourceConnector(ABC):
    """Common interface for all public ATS and authorized job source connectors."""

    source_name: str

    @abstractmethod
    async def fetch_jobs(
        self, company_identifier: str, company_name: str | None = None, country_hint: str | None = None
    ) -> list[NormalizedJob]:
        """Fetch and normalize active jobs for the given company identifier."""
        raise NotImplementedError

    @abstractmethod
    def normalize_job(
        self, raw_job: dict[str, Any], company_name: str, country_hint: str | None = None
    ) -> NormalizedJob:
        """Convert a raw source payload into a NormalizedJob."""
        raise NotImplementedError
