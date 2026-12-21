from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class ExtractedEducation(BaseModel):
    institution: str
    degree: str | None = None
    field_of_study: str | None = None
    start_year: int | None = None
    end_year: int | None = None


class ExtractedExperience(BaseModel):
    company: str
    title: str
    location: str | None = None
    start_date: str | None = None
    end_date: str | None = None
    is_current: bool = False
    description: str | None = None


class ExtractedProject(BaseModel):
    name: str
    description: str | None = None
    url: str | None = None
    technologies: list[str] = Field(default_factory=list)


class ResumeStructuredData(BaseModel):
    """Schema-constrained output for Ollama resume extraction."""

    full_name: str | None = None
    email: str | None = None
    phone_number: str | None = None
    professional_summary: str | None = None
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    total_experience_years: float | None = Field(default=None, ge=0, le=60)
    previous_employers: list[str] = Field(default_factory=list)
    job_titles: list[str] = Field(default_factory=list)
    experience: list[ExtractedExperience] = Field(default_factory=list)
    education: list[ExtractedEducation] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    projects: list[ExtractedProject] = Field(default_factory=list)
    achievements: list[str] = Field(default_factory=list)
    preferred_job_roles: list[str] = Field(default_factory=list)


class AICandidateProfileOutput(BaseModel):
    """Schema-constrained output for Ollama AI candidate profiling."""

    primary_skills: list[str] = Field(default_factory=list)
    secondary_skills: list[str] = Field(default_factory=list)
    experience_level: str = "mid"
    suitable_job_titles: list[str] = Field(default_factory=list)
    industry_preferences: list[str] = Field(default_factory=list)
    location_preferences: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    potential_career_paths: list[str] = Field(default_factory=list)


class ResumeExtractionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    resume_id: str
    model_used: str
    status: str
    structured_data: dict
    ai_profile: dict
    is_confirmed_by_candidate: bool
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


class ResumeResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    candidate_id: str
    original_filename: str
    content_type: str
    file_size_bytes: int
    file_extension: str
    extracted_text: str | None = None
    extraction_method: str | None = None
    is_primary: bool
    created_at: datetime
    updated_at: datetime
    extraction: ResumeExtractionResponse | None = None


class ResumeProfileConfirmRequest(BaseModel):
    """Candidate-reviewed and edited structured profile data."""

    headline: str | None = Field(default=None, max_length=255)
    summary: str | None = None
    phone: str | None = Field(default=None, max_length=50)
    total_experience_years: float | None = Field(default=None, ge=0, le=60)
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    education: list[dict] = Field(default_factory=list)
    experience: list[dict] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    projects: list[dict] = Field(default_factory=list)
    preferred_roles: list[str] = Field(default_factory=list)


class RawResumeAnalysisRequest(BaseModel):
    resume_text: str = Field(min_length=20)
