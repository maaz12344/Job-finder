from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import get_current_user, require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.schemas.auth import MessageResponse
from app.schemas.job import (
    JobImportRequest,
    JobListResponse,
    JobResponse,
    JobSearchFilters,
    SyncResultResponse,
)
from app.schemas.matching import JobMatchResponse
from app.services.job_service import JobService
from app.services.matching_service import MatchingService

router = APIRouter(prefix="/jobs", tags=["Jobs"])


@router.get("", response_model=JobListResponse)
async def list_jobs(
    query: str | None = None,
    country: str | None = None,
    city: str | None = None,
    workplace_type: str | None = None,
    employment_type: str | None = None,
    company: str | None = None,
    skill: str | None = None,
    salary_min: int | None = None,
    visa_sponsorship: bool | None = None,
    sort_by: str = "published_at",
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    db: AsyncSession = Depends(get_db),
) -> JobListResponse:
    filters = JobSearchFilters(
        query=query,
        country=country,
        city=city,
        workplace_type=workplace_type,
        employment_type=employment_type,
        company=company,
        skill=skill,
        salary_min=salary_min,
        visa_sponsorship=visa_sponsorship,
        sort_by=sort_by,
        page=page,
        page_size=page_size,
    )
    items, total = await JobService(db).search_jobs(filters)
    return JobListResponse(
        items=[JobResponse.model_validate(j) for j in items],
        total=total,
        page=filters.page,
        page_size=filters.page_size,
    )


@router.post("/search", response_model=JobListResponse)
async def search_jobs(
    filters: JobSearchFilters,
    db: AsyncSession = Depends(get_db),
) -> JobListResponse:
    items, total = await JobService(db).search_jobs(filters)
    return JobListResponse(
        items=[JobResponse.model_validate(j) for j in items],
        total=total,
        page=filters.page,
        page_size=filters.page_size,
    )


@router.get("/recommended", response_model=list[JobMatchResponse])
async def get_recommended_jobs(
    limit: int = Query(default=20, ge=1, le=50),
    use_embeddings: bool = True,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> list[JobMatchResponse]:
    matches = await MatchingService(db).compute_recommended_jobs(
        current_user.id, limit=limit, use_embeddings=use_embeddings
    )
    return [JobMatchResponse.model_validate(m) for m in matches]


@router.get("/saved", response_model=list[JobResponse])
async def list_saved_jobs(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> list[JobResponse]:
    jobs = await JobService(db).list_saved_jobs_for_user(current_user.id)
    return [JobResponse.model_validate(j) for j in jobs]


@router.post("/import", response_model=JobResponse, status_code=201)
async def import_clipped_job(
    payload: JobImportRequest,
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    job = await JobService(db).import_single_job(payload)
    return JobResponse.model_validate(job)


@router.post("/sync-feeds", response_model=list[SyncResultResponse])
async def sync_public_market_feeds(
    country: str = Query(default="in"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> list[SyncResultResponse]:
    return await JobService(db).sync_market_feeds(adzuna_country=country)


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(job_id: str, db: AsyncSession = Depends(get_db)) -> JobResponse:
    job = await JobService(db).get_job(job_id)
    return JobResponse.model_validate(job)


@router.post("/{job_id}/save", response_model=MessageResponse)
async def save_job(
    job_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await JobService(db).save_job_for_user(current_user.id, job_id)
    return MessageResponse(message="Job saved.")


@router.delete("/{job_id}/save", response_model=MessageResponse)
async def unsave_job(
    job_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await JobService(db).unsave_job_for_user(current_user.id, job_id)
    return MessageResponse(message="Job removed from saved list.")
