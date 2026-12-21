from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.schemas.application import (
    ApplicationApproveRequest,
    ApplicationCreateRequest,
    ApplicationResponse,
    ApplicationUpdateRequest,
)
from app.services.application_service import ApplicationService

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
