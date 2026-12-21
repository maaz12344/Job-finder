from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.repositories.job_repository import JobRepository
from app.schemas.job import (
    CompanyBoardCreate,
    CompanyBoardResponse,
    JobSourceCreate,
    JobSourceResponse,
    SyncResultResponse,
)
from app.services.job_service import JobService

router = APIRouter(prefix="/admin", tags=["Admin Job Discovery"])


@router.post("/job-sources", response_model=JobSourceResponse, status_code=201)
async def create_job_source(
    payload: JobSourceCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> JobSourceResponse:
    src = await JobService(db).create_job_source(payload)
    return JobSourceResponse.model_validate(src)


@router.get("/job-sources", response_model=list[JobSourceResponse])
async def list_job_sources(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[JobSourceResponse]:
    sources = await JobRepository(db).list_job_sources()
    return [JobSourceResponse.model_validate(s) for s in sources]


@router.post("/company-boards", response_model=CompanyBoardResponse, status_code=201)
async def register_company_board(
    payload: CompanyBoardCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> CompanyBoardResponse:
    board = await JobService(db).register_company_board(payload)
    return CompanyBoardResponse.model_validate(board)


@router.get("/company-boards", response_model=list[CompanyBoardResponse])
async def list_company_boards(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[CompanyBoardResponse]:
    boards = await JobRepository(db).list_company_boards()
    return [CompanyBoardResponse.model_validate(b) for b in boards]


@router.post("/job-sources/sync-feeds", response_model=list[SyncResultResponse])
async def sync_market_feeds_admin(
    country: str = "in",
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[SyncResultResponse]:
    return await JobService(db).sync_market_feeds(adzuna_country=country)


@router.post("/company-boards/sync-all", response_model=list[SyncResultResponse])
async def sync_all_company_boards(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[SyncResultResponse]:
    return await JobService(db).sync_all_active_boards()


@router.post("/company-boards/{board_id}/sync", response_model=SyncResultResponse)
async def sync_company_board(
    board_id: str,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> SyncResultResponse:
    return await JobService(db).sync_company_board(board_id)
