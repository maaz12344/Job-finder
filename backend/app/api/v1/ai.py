from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.ollama_client import AIServiceError, OllamaClient
from app.ai.service import AIService
from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.models.job import Job
from app.models.user import User, UserRole
from app.schemas.application import (
    ApplicationEmailGenRequest,
    CoverLetterRequest,
    CoverLetterResponse,
    GeneratedEmailOutput,
)
from app.schemas.matching import JobMatchRequest, JobMatchResponse
from app.schemas.phase6 import (
    InterviewFeedbackOutput,
    InterviewFeedbackRequest,
    InterviewPrepOutput,
    InterviewPrepRequest,
)
from app.schemas.resume import RawResumeAnalysisRequest
from app.services.candidate_service import CandidateService
from app.services.matching_service import MatchingService
from sqlalchemy import select

router = APIRouter(prefix="/ai", tags=["AI"])


@router.get("/status")
async def ai_model_status(current_user: User = Depends(get_current_user)) -> dict:
    return await OllamaClient().check_model_availability()


@router.post("/resume-analysis")
async def analyze_raw_resume(
    payload: RawResumeAnalysisRequest,
    current_user: User = Depends(get_current_user),
) -> dict:
    service = AIService()
    try:
        structured = await service.extract_resume_information(payload.resume_text)
        profile = await service.build_candidate_profile(structured)
        return {
            "structured_data": structured.model_dump(),
            "ai_profile": profile.model_dump(),
        }
    except AIServiceError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Local Ollama AI service error: {exc}",
        ) from exc


@router.post("/job-match", response_model=JobMatchResponse)
async def calculate_job_match(
    payload: JobMatchRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> JobMatchResponse:
    match_obj = await MatchingService(db).match_single_job(
        user_id=current_user.id,
        job_id=payload.job_id,
        weights=payload.weights,
        use_embeddings=payload.use_embeddings,
    )
    return JobMatchResponse.model_validate(match_obj)


@router.post("/cover-letter", response_model=CoverLetterResponse)
async def generate_cover_letter(
    payload: CoverLetterRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CoverLetterResponse:
    job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    try:
        text = await AIService().generate_cover_letter(
            candidate_name=current_user.full_name,
            candidate_summary=profile.summary or "",
            candidate_skills=profile.technical_skills,
            experience_years=profile.total_experience_years,
            job_title=job.title,
            company_name=job.company_name,
            job_description=job.description,
        )
        return CoverLetterResponse(job_id=job.id, cover_letter_text=text)
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc


@router.post("/interview-preparation", response_model=InterviewPrepOutput)
async def generate_interview_preparation(
    payload: InterviewPrepRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> InterviewPrepOutput:
    job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    try:
        return await AIService().generate_interview_prep(
            job_title=job.title,
            company_name=job.company_name,
            job_description=job.description,
            candidate_skills=profile.technical_skills,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc


@router.post("/interview-feedback", response_model=InterviewFeedbackOutput)
async def evaluate_interview_answer(
    payload: InterviewFeedbackRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> InterviewFeedbackOutput:
    role_title = payload.role_title
    if payload.job_id:
        job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
        if job:
            role_title = job.title
    try:
        return await AIService().evaluate_interview_answer(
            question=payload.question,
            candidate_answer=payload.answer,
            job_title=role_title,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc


@router.post("/application-email", response_model=GeneratedEmailOutput)
async def generate_application_email(
    payload: ApplicationEmailGenRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> GeneratedEmailOutput:
    job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    try:
        return await AIService().generate_application_email(
            candidate_name=current_user.full_name,
            candidate_skills=profile.technical_skills,
            job_title=job.title,
            company_name=job.company_name,
            cover_letter_excerpt=profile.summary or job.description[:400],
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc


@router.post("/interview-preparation", response_model=InterviewPrepOutput)
async def generate_interview_preparation(
    payload: InterviewPrepRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> InterviewPrepOutput:
    job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    try:
        return await AIService().generate_interview_prep(
            job_title=job.title,
            company_name=job.company_name,
            job_description=job.description,
            candidate_skills=profile.technical_skills,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc


@router.post("/interview-feedback", response_model=InterviewFeedbackOutput)
async def evaluate_interview_answer(
    payload: InterviewFeedbackRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> InterviewFeedbackOutput:
    role_title = payload.role_title
    if payload.job_id:
        job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
        if job:
            role_title = job.title
    try:
        return await AIService().evaluate_interview_answer(
            question=payload.question,
            candidate_answer=payload.answer,
            job_title=role_title,
        )
    except AIServiceError as exc:
        raise HTTPException(status_code=503, detail=f"Local Ollama AI service error: {exc}") from exc
