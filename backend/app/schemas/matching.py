from datetime import datetime
from pydantic import BaseModel, ConfigDict, Field

from app.schemas.job import JobResponse


class MatchWeights(BaseModel):
    skills: float = Field(default=0.35, ge=0.0, le=1.0)
    experience: float = Field(default=0.20, ge=0.0, le=1.0)
    role: float = Field(default=0.15, ge=0.0, le=1.0)
    education: float = Field(default=0.05, ge=0.0, le=1.0)
    location: float = Field(default=0.10, ge=0.0, le=1.0)
    other: float = Field(default=0.15, ge=0.0, le=1.0)


class JobMatchRequest(BaseModel):
    job_id: str
    use_embeddings: bool = True
    weights: MatchWeights | None = None


class JobMatchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    candidate_id: str
    job_id: str
    overall_score: float
    skills_score: float
    experience_score: float
    role_score: float
    education_score: float
    location_score: float
    other_score: float
    semantic_similarity: float | None = None
    matching_skills: list[str]
    missing_skills: list[str]
    experience_compatibility: str
    location_compatibility: str
    recommendation_reasons: list[str]
    weights_used: dict
    disclaimer: str
    updated_at: datetime
    job: JobResponse
