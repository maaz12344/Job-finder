from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.automation.adapters import get_career_page_adapter
from app.automation.base import CandidateFormContext, CareerPagePreparationResult
from app.core.database import get_db
from app.models.job import Job
from app.models.resume import Resume
from app.models.user import User, UserRole
from app.schemas.application import (
    ApplicationApproveRequest,
    ApplicationCreateRequest,
    ApplicationResponse,
    ApplicationUpdateRequest,
)
from app.schemas.phase6 import CareerPagePrepareRequest
from app.services.application_service import ApplicationService
from app.services.candidate_service import CandidateService

router = APIRouter(prefix="/applications", tags=["Applications"])


@router.post("", response_model=ApplicationResponse, status_code=201)
async def create_application(
    payload: ApplicationCreateRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).create_application(current_user, payload)
    return ApplicationResponse.model_validate(app_obj)


@router.get("", response_model=list[ApplicationResponse])
async def list_applications(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> list[ApplicationResponse]:
    apps = await ApplicationService(db).list_applications(current_user.id)
    return [ApplicationResponse.model_validate(a) for a in apps]


@router.get("/{application_id}", response_model=ApplicationResponse)
async def get_application(
    application_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).get_application(current_user.id, application_id)
    return ApplicationResponse.model_validate(app_obj)


@router.put("/{application_id}", response_model=ApplicationResponse)
async def update_application(
    application_id: str,
    payload: ApplicationUpdateRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).update_application(
        current_user.id, application_id, payload
    )
    return ApplicationResponse.model_validate(app_obj)


@router.post("/{application_id}/approve", response_model=ApplicationResponse)
async def approve_application(
    application_id: str,
    payload: ApplicationApproveRequest = ApplicationApproveRequest(),
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).approve_application(
        current_user.id, application_id, payload
    )
    return ApplicationResponse.model_validate(app_obj)


@router.post("/{application_id}/reject", response_model=ApplicationResponse)
async def reject_application(
    application_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).reject_application(current_user.id, application_id)
    return ApplicationResponse.model_validate(app_obj)


@router.post("/{application_id}/withdraw", response_model=ApplicationResponse)
async def withdraw_application(
    application_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> ApplicationResponse:
    app_obj = await ApplicationService(db).withdraw_application(current_user.id, application_id)
    return ApplicationResponse.model_validate(app_obj)


@router.post("/career-page/prepare", response_model=CareerPagePreparationResult)
async def prepare_career_page_application(
    payload: CareerPagePrepareRequest,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CareerPagePreparationResult:
    job = (await db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")

    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    resume_path: str | None = None
    if payload.resume_id:
        res = (
            await db.execute(
                select(Resume).where(
                    Resume.id == payload.resume_id,
                    Resume.candidate_id == profile.id,
                    Resume.deleted_at.is_(None),
                )
            )
        ).scalar_one_or_none()
        if res:
            resume_path = res.stored_path

    adapter = get_career_page_adapter(job.application_url)
    context = CandidateFormContext(
        full_name=current_user.full_name,
        email=current_user.email,
        phone=profile.phone,
        linkedin_url=profile.linkedin_url,
        github_url=profile.github_url,
        portfolio_url=profile.portfolio_url,
        resume_path=resume_path,
    )
    return await adapter.prepare_application(job.application_url, context)
