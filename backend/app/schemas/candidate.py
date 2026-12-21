from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class EducationItem(BaseModel):
    institution: str
    degree: str
    field_of_study: str | None = None
    start_year: int | None = None
    end_year: int | None = None


class ExperienceItem(BaseModel):
    company: str
    title: str
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    is_current: bool = False
    description: str | None = None


class ProjectItem(BaseModel):
    name: str
    description: str | None = None
    url: str | None = None
    technologies: list[str] = Field(default_factory=list)


class CandidateProfileUpdate(BaseModel):
    headline: str | None = Field(default=None, max_length=255)
    summary: str | None = None
    phone: str | None = Field(default=None, max_length=50)
    current_country: str | None = Field(default=None, max_length=100)
    current_city: str | None = Field(default=None, max_length=100)
    total_experience_years: float | None = Field(default=None, ge=0, le=60)
    technical_skills: list[str] | None = None
    soft_skills: list[str] | None = None
    education: list[EducationItem] | None = None
    experience: list[ExperienceItem] | None = None
    certifications: list[str] | None = None
    projects: list[ProjectItem] | None = None
    preferred_roles: list[str] | None = None
    linkedin_url: str | None = Field(default=None, max_length=500)
    github_url: str | None = Field(default=None, max_length=500)
    portfolio_url: str | None = Field(default=None, max_length=500)


class CandidateProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    headline: str | None = None
    summary: str | None = None
    phone: str | None = None
    current_country: str | None = None
    current_city: str | None = None
    total_experience_years: float | None = None
    technical_skills: list[str]
    soft_skills: list[str]
    education: list[dict]
    experience: list[dict]
    certifications: list[str]
    projects: list[dict]
    preferred_roles: list[str]
    linkedin_url: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None
    created_at: datetime
    updated_at: datetime


class CandidatePreferencesUpdate(BaseModel):
    preferred_countries: list[str] | None = None
    preferred_cities: list[str] | None = None
    workplace_types: list[str] | None = None
    employment_types: list[str] | None = None
    expected_salary_min: int | None = Field(default=None, ge=0)
    expected_salary_max: int | None = Field(default=None, ge=0)
    salary_currency: str | None = Field(default=None, max_length=10)
    open_to_relocation: bool | None = None
    requires_visa_sponsorship: bool | None = None
    work_authorizations: list[str] | None = None
    notice_period_days: int | None = Field(default=None, ge=0, le=365)


class CandidatePreferencesResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    candidate_id: str
    preferred_countries: list[str]
    preferred_cities: list[str]
    workplace_types: list[str]
    employment_types: list[str]
    expected_salary_min: int | None = None
    expected_salary_max: int | None = None
    salary_currency: str
    open_to_relocation: bool
    requires_visa_sponsorship: bool
    work_authorizations: list[str]
    notice_period_days: int | None = None
    created_at: datetime
    updated_at: datetime


class CountryResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    code: str
    name: str
    default_currency: str
    is_remote_region: bool
    is_active: bool
