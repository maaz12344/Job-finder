from fastapi import APIRouter, Depends, HTTPException, status

from app.ai.ollama_client import AIServiceError, OllamaClient
from app.ai.service import AIService
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.resume import RawResumeAnalysisRequest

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
