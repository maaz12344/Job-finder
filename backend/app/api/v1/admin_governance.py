from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.application import Application
from app.models.audit import AuditLog
from app.models.country import SupportedCountry
from app.models.job import CompanyJobBoard, Job, JobSource, JobStatus
from app.models.user import User, UserRole
from app.schemas.auth import UserResponse
from app.schemas.candidate import CountryResponse

router = APIRouter(prefix="/admin", tags=["Admin Governance"])


@router.get("/overview")
async def get_admin_overview(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    total_users = int((await db.execute(select(func.count(User.id)))).scalar_one() or 0)
    active_jobs = int(
        (await db.execute(select(func.count(Job.id)).where(Job.status == JobStatus.ACTIVE))).scalar_one()
        or 0
    )
    total_apps = int((await db.execute(select(func.count(Application.id)))).scalar_one() or 0)
    active_boards = int(
        (
            await db.execute(
                select(func.count(CompanyJobBoard.id)).where(CompanyJobBoard.integration_status == "active")
            )
        ).scalar_one()
        or 0
    )
    active_countries = int(
        (
            await db.execute(
                select(func.count(SupportedCountry.id)).where(SupportedCountry.is_active.is_(True))
            )
        ).scalar_one()
        or 0
    )
    return {
        "total_users": total_users,
        "active_jobs": active_jobs,
        "total_applications": total_apps,
        "active_boards": active_boards,
        "active_countries": active_countries,
    }


@router.get("/users", response_model=list[UserResponse])
async def list_users(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[UserResponse]:
    users = (await db.execute(select(User).order_by(User.created_at.desc()))).scalars().all()
    return [UserResponse.model_validate(u) for u in users]


@router.post("/users/{user_id}/toggle", response_model=UserResponse)
async def toggle_user_status(
    user_id: str,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> UserResponse:
    target = (await db.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=404, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account.")
    target.is_active = not target.is_active
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="admin.user_toggle",
            resource_type="user",
            resource_id=target.id,
            details={"is_active": target.is_active},
        )
    )
    await db.commit()
    await db.refresh(target)
    return UserResponse.model_validate(target)


@router.post("/job-sources/{source_id}/toggle")
async def toggle_job_source(
    source_id: str,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    src = (await db.execute(select(JobSource).where(JobSource.id == source_id))).scalar_one_or_none()
    if not src:
        raise HTTPException(status_code=404, detail="Job source not found.")
    src.is_enabled = not src.is_enabled
    await db.commit()
    return {"id": src.id, "is_active": src.is_enabled}


@router.post("/company-boards/{board_id}/toggle")
async def toggle_company_board(
    board_id: str,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    board = (
        await db.execute(select(CompanyJobBoard).where(CompanyJobBoard.id == board_id))
    ).scalar_one_or_none()
    if not board:
        raise HTTPException(status_code=404, detail="Company board not found.")
    board.integration_status = "disabled" if board.integration_status == "active" else "active"
    await db.commit()
    return {"id": board.id, "integration_status": board.integration_status}


@router.get("/countries", response_model=list[CountryResponse])
async def list_all_countries(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[CountryResponse]:
    items = (await db.execute(select(SupportedCountry).order_by(SupportedCountry.name))).scalars().all()
    return [CountryResponse.model_validate(c) for c in items]


@router.post("/countries/{code}/toggle", response_model=CountryResponse)
async def toggle_country(
    code: str,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> CountryResponse:
    country = (
        await db.execute(select(SupportedCountry).where(SupportedCountry.code == code.upper()))
    ).scalar_one_or_none()
    if not country:
        raise HTTPException(status_code=404, detail="Country not found.")
    country.is_active = not country.is_active
    await db.commit()
    await db.refresh(country)
    return CountryResponse.model_validate(country)


@router.get("/audit-logs")
async def list_audit_logs(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    logs = (
        await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50))
    ).scalars().all()
    return [
        {
            "id": l.id,
            "user_id": l.user_id,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "details": l.details or {},
            "created_at": l.created_at,
        }
        for l in logs
    ]
