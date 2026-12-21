from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field


class InterviewQuestionItem(BaseModel):
    question: str
    focus_area: str
    suggested_structure: str


class InterviewPrepOutput(BaseModel):
    technical_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    hr_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    role_specific_questions: list[InterviewQuestionItem] = Field(default_factory=list)
    scenario_questions: list[InterviewQuestionItem] = Field(default_factory=list)


class InterviewPrepRequest(BaseModel):
    job_id: str


class InterviewFeedbackRequest(BaseModel):
    job_id: str | None = None
    role_title: str = "Software Engineer"
    question: str = Field(min_length=5)
    answer: str = Field(min_length=5)


class InterviewFeedbackOutput(BaseModel):
    score_out_of_10: float = Field(ge=0, le=10)
    strengths: list[str] = Field(default_factory=list)
    improvements: list[str] = Field(default_factory=list)
    improved_sample_outline: str


class CareerPagePrepareRequest(BaseModel):
    job_id: str
    resume_id: str | None = None


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    category: str
    title: str
    message: str
    link: str | None = None
    is_read: bool
    read_at: datetime | None = None
    created_at: datetime


class NotificationPreferenceUpdate(BaseModel):
    in_app_enabled: bool | None = None
    email_enabled: bool | None = None
    frequency: str | None = Field(default=None, pattern="^(instant|daily|weekly)$")
    min_match_score: int | None = Field(default=None, ge=0, le=100)


class NotificationPreferenceResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    user_id: str
    in_app_enabled: bool
    email_enabled: bool
    frequency: str
    min_match_score: int
