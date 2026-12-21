from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.schemas.auth import MessageResponse
from app.schemas.resume import (
    ResumeExtractionResponse,
    ResumeProfileConfirmRequest,
    ResumeResponse,
)
from app.services.resume_service import ResumeService

router = APIRouter(prefix="/resumes", tags=["Resumes"])


@router.post("/upload", response_model=ResumeResponse, status_code=201)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ResumeResponse:
    resume = await ResumeService(db).upload_resume(current_user.id, file)
    return ResumeResponse.model_validate(resume)


@router.get("", response_model=list[ResumeResponse])
async def list_resumes(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> list[ResumeResponse]:
    resumes = await ResumeService(db).list_resumes(current_user.id)
    return [ResumeResponse.model_validate(r) for r in resumes]


@router.get("/{resume_id}", response_model=ResumeResponse)
async def get_resume(
    resume_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ResumeResponse:
    resume = await ResumeService(db).get_resume(current_user.id, resume_id)
    return ResumeResponse.model_validate(resume)


@router.post("/{resume_id}/analyze", response_model=ResumeExtractionResponse)
async def analyze_resume(
    resume_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ResumeExtractionResponse:
    extraction = await ResumeService(db).analyze_resume(current_user.id, resume_id)
    return ResumeExtractionResponse.model_validate(extraction)


@router.put("/{resume_id}/profile", response_model=ResumeExtractionResponse)
async def confirm_resume_profile(
    resume_id: str,
    payload: ResumeProfileConfirmRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ResumeExtractionResponse:
    extraction = await ResumeService(db).confirm_and_apply_profile(
        current_user.id, resume_id, payload
    )
    return ResumeExtractionResponse.model_validate(extraction)


@router.delete("/{resume_id}", response_model=MessageResponse)
async def delete_resume(
    resume_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await ResumeService(db).delete_resume(current_user.id, resume_id)
    return MessageResponse(message="Resume deleted successfully.")
