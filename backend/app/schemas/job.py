from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.models.job import JobStatus


class JobSourceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    source_type: str = Field(min_length=2, max_length=50)
    base_url: str | None = None
    is_enabled: bool = True
    rate_limit_per_minute: int = Field(default=30, ge=1, le=600)
    config: dict = Field(default_factory=dict)


class JobSourceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    source_type: str
    base_url: str | None = None
    is_enabled: bool
    rate_limit_per_minute: int
    last_synced_at: datetime | None = None
    last_error: str | None = None
    created_at: datetime


class CompanyBoardCreate(BaseModel):
    company_name: str = Field(min_length=2, max_length=255)
    website: str | None = None
    career_page_url: str | None = None
    country: str | None = None
    ats_provider: str = Field(
        pattern="^(greenhouse|lever|ashby|career_page|remotive|arbeitnow|himalayas|adzuna)$"
    )
    ats_identifier: str = Field(min_length=1, max_length=255)


class CompanyBoardResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    company_id: str
    ats_provider: str
    ats_identifier: str
    career_page_url: str | None = None
    country: str | None = None
    integration_status: str
    last_successful_collection_at: datetime | None = None
    last_error: str | None = None


class JobResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    company_id: str | None = None
    title: str
    company_name: str
    description: str
    location: str | None = None
    country: str | None = None
    city: str | None = None
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str | None = None
    employment_type: str
    workplace_type: str
    required_skills: list[str]
    preferred_skills: list[str]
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
    status: JobStatus
    created_at: datetime


class JobListResponse(BaseModel):
    items: list[JobResponse]
    total: int
    page: int
    page_size: int


class JobSearchFilters(BaseModel):
    query: str | None = None
    country: str | None = None
    city: str | None = None
    workplace_type: str | None = None
    employment_type: str | None = None
    company: str | None = None
    skill: str | None = None
    salary_min: int | None = None
    visa_sponsorship: bool | None = None
    sort_by: str = "published_at"
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=100)


class SyncResultResponse(BaseModel):
    board_id: str | None = None
    source_id: str | None = None
    fetched_count: int
    created_count: int
    updated_count: int
    deduplicated_count: int
    errors: list[str] = Field(default_factory=list)


class JobImportRequest(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    company_name: str = Field(min_length=1, max_length=255)
    description: str = Field(min_length=10, max_length=20000)
    application_url: str = Field(min_length=5, max_length=1000)
    original_job_url: str | None = Field(default=None, max_length=1000)
    location: str | None = Field(default=None, max_length=255)
    country: str | None = Field(default=None, max_length=100)
    city: str | None = Field(default=None, max_length=100)
    workplace_type: str = Field(default="hybrid", max_length=50)
    employment_type: str = Field(default="full_time", max_length=50)
    required_skills: list[str] = Field(default_factory=list)
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str | None = None
    source_name: str = Field(default="chrome_clipper", max_length=80)
    source_job_id: str | None = Field(default=None, max_length=255)
