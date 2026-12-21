from datetime import datetime
from pydantic import BaseModel, ConfigDict, EmailStr, Field

from app.models.application import ApplicationStatus
from app.schemas.job import JobResponse


class GeneratedEmailOutput(BaseModel):
    subject: str
    body: str


class CoverLetterRequest(BaseModel):
    job_id: str
    tone: str = Field(default="executive", pattern="^(executive|technical|concise)$")
    custom_focus: str | None = Field(default=None, max_length=500)


class CoverLetterResponse(BaseModel):
    job_id: str
    cover_letter_text: str


class ApplicationEmailGenRequest(BaseModel):
    job_id: str
    tone: str = Field(default="executive", pattern="^(executive|technical|concise)$")
    custom_focus: str | None = Field(default=None, max_length=500)


class EmailConnectionCreate(BaseModel):
    provider: str = Field(pattern="^(gmail|microsoft)$")
    email_address: EmailStr
    access_token: str = Field(min_length=5)
    refresh_token: str | None = None
    scopes: list[str] = Field(default_factory=lambda: ["send"])


class EmailConnectionResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    provider: str
    email_address: str
    scopes: list[str]
    is_active: bool
    daily_sent_count: int
    last_sent_at: datetime | None = None
    created_at: datetime


class ApplicationCreateRequest(BaseModel):
    job_id: str
    resume_id: str | None = None
    channel: str = Field(default="email", pattern="^(email|career_page|recruiter_portal)$")
    email_recipient: EmailStr | None = None
    email_subject: str | None = None
    email_body: str | None = None
    cover_letter_text: str | None = None
    notes: str | None = None
    generate_with_ai: bool = False


class ApplicationUpdateRequest(BaseModel):
    email_recipient: EmailStr | None = None
    email_subject: str | None = None
    email_body: str | None = None
    cover_letter_text: str | None = None
    notes: str | None = None
    follow_up_date: datetime | None = None


class ApplicationApproveRequest(BaseModel):
    provider: str | None = Field(default=None, pattern="^(gmail|microsoft|mock)$")


class ApplicationEventResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    event_type: str
    from_status: str | None = None
    to_status: str | None = None
    details: dict | None = None
    created_at: datetime


class ApplicationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    candidate_id: str
    job_id: str
    resume_id: str | None = None
    channel: str
    status: ApplicationStatus
    application_url: str | None = None
    email_recipient: str | None = None
    email_subject: str | None = None
    email_body: str | None = None
    cover_letter_text: str | None = None
    submission_confirmation: str | None = None
    notes: str | None = None
    applied_at: datetime | None = None
    follow_up_date: datetime | None = None
    created_at: datetime
    updated_at: datetime
    job: JobResponse
    events: list[ApplicationEventResponse] = Field(default_factory=list)
