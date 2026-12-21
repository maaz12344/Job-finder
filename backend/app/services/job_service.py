from datetime import datetime, timedelta, timezone
import hashlib
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.collectors.base import (
    NormalizedJob,
    compute_dedup_hash,
    extract_skills_from_text,
    infer_country_and_city,
    infer_workplace_type,
)
from app.collectors.registry import get_connector
from app.core.config import get_settings
from app.models.job import Company, CompanyJobBoard, Job, JobSource, JobStatus
from app.repositories.job_repository import JobRepository
from app.schemas.job import (
    CompanyBoardCreate,
    JobImportRequest,
    JobSearchFilters,
    JobSourceCreate,
    SyncResultResponse,
)
from app.services.candidate_service import CandidateService


class JobService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = JobRepository(db)

    async def create_job_source(self, payload: JobSourceCreate) -> JobSource:
        existing = (
            await self.db.execute(select(JobSource).where(JobSource.name == payload.name))
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(status_code=409, detail="Job source with this name already exists.")
        source = JobSource(**payload.model_dump())
        self.db.add(source)
        await self.db.commit()
        await self.db.refresh(source)
        return source

    async def register_company_board(self, payload: CompanyBoardCreate) -> CompanyJobBoard:
        existing = (
            await self.db.execute(
                select(CompanyJobBoard).where(
                    CompanyJobBoard.ats_provider == payload.ats_provider,
                    CompanyJobBoard.ats_identifier == payload.ats_identifier,
                )
            )
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(status_code=409, detail="Company job board already registered.")

        company = await self.repo.get_or_create_company(
            name=payload.company_name,
            website=payload.website,
            career_page_url=payload.career_page_url,
            country=payload.country,
        )
        board = CompanyJobBoard(
            company_id=company.id,
            ats_provider=payload.ats_provider,
            ats_identifier=payload.ats_identifier,
            career_page_url=payload.career_page_url,
            country=payload.country,
            integration_status="active",
        )
        self.db.add(board)
        await self.db.commit()
        await self.db.refresh(board)
        return board

    async def upsert_normalized_job(
        self,
        item: NormalizedJob,
        company_id: str | None = None,
        job_source_id: str | None = None,
        board_id: str | None = None,
    ) -> str:
        """
        Insert or update a normalized job with idempotent deduplication.
        Returns 'created', 'updated', or 'deduplicated'.
        """
        now = datetime.now(timezone.utc)
        dedup_hash = compute_dedup_hash(item.company_name, item.title, item.location)
        normalized_title = " ".join(item.title.strip().lower().split())

        if not company_id:
            company = await self.repo.get_or_create_company(item.company_name, country=item.country)
            company_id = company.id

        # 1. Exact match by (source_name, source_job_id)
        existing = await self.repo.get_by_source_and_external_id(
            item.source_name, item.source_job_id
        )
        if existing:
            existing.title = item.title
            existing.normalized_title = normalized_title
            existing.description = item.description
            existing.location = item.location
            existing.country = item.country
            existing.city = item.city
            existing.salary_min = item.salary_min
            existing.salary_max = item.salary_max
            existing.salary_currency = item.salary_currency
            existing.employment_type = item.employment_type
            existing.workplace_type = item.workplace_type
            existing.required_skills = item.required_skills
            existing.original_job_url = item.original_job_url
            existing.application_url = item.application_url
            existing.last_updated_at = item.last_updated_at or now
            existing.last_verified_at = now
            existing.status = JobStatus.ACTIVE
            existing.dedup_hash = dedup_hash
            return "updated"

        # 2. Cross-source duplicate check by dedup_hash or original_job_url
        dup = await self.repo.get_by_dedup_hash_or_url(dedup_hash, item.original_job_url)
        if dup:
            dup.last_verified_at = now
            return "deduplicated"

        new_job = Job(
            company_id=company_id,
            job_source_id=job_source_id,
            company_job_board_id=board_id,
            title=item.title,
            normalized_title=normalized_title,
            company_name=item.company_name,
            description=item.description,
            location=item.location,
            country=item.country,
            city=item.city,
            salary_min=item.salary_min,
            salary_max=item.salary_max,
            salary_currency=item.salary_currency,
            employment_type=item.employment_type,
            workplace_type=item.workplace_type,
            required_skills=item.required_skills,
            preferred_skills=item.preferred_skills,
            experience_min_years=item.experience_min_years,
            experience_max_years=item.experience_max_years,
            education_requirements=item.education_requirements,
            visa_sponsorship=item.visa_sponsorship,
            source_name=item.source_name,
            source_job_id=item.source_job_id,
            original_job_url=item.original_job_url,
            application_url=item.application_url,
            published_at=item.published_at or now,
            last_updated_at=item.last_updated_at,
            last_verified_at=now,
            status=JobStatus.ACTIVE,
            dedup_hash=dedup_hash,
        )
        self.db.add(new_job)
        await self.db.flush()
        return "created"

    async def sync_company_board(self, board_id: str) -> SyncResultResponse:
        board = (
            await self.db.execute(select(CompanyJobBoard).where(CompanyJobBoard.id == board_id))
        ).scalar_one_or_none()
        if not board:
            raise HTTPException(status_code=404, detail="Company job board not found.")
        if board.integration_status != "active":
            raise HTTPException(status_code=400, detail="Company job board integration is not active.")

        company = (
            await self.db.execute(select(Company).where(Company.id == board.company_id))
        ).scalar_one_or_none()
        company_name = company.name if company else board.ats_identifier

        connector = get_connector(board.ats_provider)
        created = updated = deduped = 0
        errors: list[str] = []
        fetched: list[NormalizedJob] = []

        try:
            target_identifier = (
                board.career_page_url or board.ats_identifier
                if board.ats_provider == "career_page"
                else board.ats_identifier
            )
            fetched = await connector.fetch_jobs(
                company_identifier=target_identifier,
                company_name=company_name,
                country_hint=board.country,
            )
            for item in fetched:
                outcome = await self.upsert_normalized_job(
                    item,
                    company_id=board.company_id,
                    job_source_id=board.job_source_id,
                    board_id=board.id,
                )
                if outcome == "created":
                    created += 1
                elif outcome == "updated":
                    updated += 1
                else:
                    deduped += 1
            board.last_successful_collection_at = datetime.now(timezone.utc)
            board.last_error = None
        except Exception as exc:
            board.last_error = str(exc)
            errors.append(str(exc))

        await self.db.commit()
        return SyncResultResponse(
            board_id=board.id,
            fetched_count=len(fetched),
            created_count=created,
            updated_count=updated,
            deduplicated_count=deduped,
            errors=errors,
        )

    async def sync_all_active_boards(self) -> list[SyncResultResponse]:
        boards = (
            await self.db.execute(
                select(CompanyJobBoard).where(CompanyJobBoard.integration_status == "active")
            )
        ).scalars().all()
        results: list[SyncResultResponse] = []
        for board in boards:
            results.append(await self.sync_company_board(board.id))
        return results

    async def sync_market_feeds(self, adzuna_country: str = "in") -> list[SyncResultResponse]:
        settings = get_settings()
        feeds: list[tuple[str, str, str | None]] = [
            ("remotive", "software-dev", "Worldwide Remote"),
            ("arbeitnow", "all", None),
            ("himalayas", "all", "Worldwide Remote"),
        ]
        if settings.ADZUNA_APP_ID and settings.ADZUNA_APP_KEY:
            feeds.append(("adzuna", adzuna_country, "India" if adzuna_country == "in" else None))

        results: list[SyncResultResponse] = []
        for provider, identifier, country_hint in feeds:
            connector = get_connector(provider)
            created = updated = deduped = 0
            fetched: list[NormalizedJob] = []
            errors: list[str] = []
            try:
                fetched = await connector.fetch_jobs(
                    company_identifier=identifier,
                    company_name=None,
                    country_hint=country_hint,
                )
                for item in fetched:
                    outcome = await self.upsert_normalized_job(item)
                    if outcome == "created":
                        created += 1
                    elif outcome == "updated":
                        updated += 1
                    else:
                        deduped += 1
            except Exception as exc:
                errors.append(str(exc))

            await self.db.commit()
            results.append(
                SyncResultResponse(
                    source_id=provider,
                    fetched_count=len(fetched),
                    created_count=created,
                    updated_count=updated,
                    deduplicated_count=deduped,
                    errors=errors,
                )
            )
        return results

    async def import_single_job(self, payload: JobImportRequest) -> Job:
        url = payload.original_job_url or payload.application_url
        if not (url.startswith("http://") or url.startswith("https://")):
            raise HTTPException(
                status_code=422, detail="Job URL must start with http:// or https://."
            )
        country, city = infer_country_and_city(
            payload.location, fallback_country=payload.country
        )
        workplace_type = infer_workplace_type(
            payload.location, payload.title, explicit=payload.workplace_type
        )
        skills = (
            payload.required_skills
            if payload.required_skills
            else extract_skills_from_text(f"{payload.title} {payload.description}")
        )
        ext_id = (
            payload.source_job_id
            or hashlib.sha256(
                f"{payload.source_name}|{url}|{payload.title}|{payload.company_name}".encode("utf-8")
            ).hexdigest()[:24]
        )
        resolved_country = payload.country or country
        resolved_city = payload.city or city
        resolved_currency = payload.salary_currency or (
            "INR" if resolved_country == "India" else None
        )
        normalized = NormalizedJob(
            title=payload.title.strip(),
            company_name=payload.company_name.strip(),
            description=payload.description.strip(),
            location=payload.location,
            country=resolved_country,
            city=resolved_city,
            salary_min=payload.salary_min,
            salary_max=payload.salary_max,
            salary_currency=resolved_currency,
            employment_type=payload.employment_type or "full_time",
            workplace_type=workplace_type,
            required_skills=skills,
            source_name=payload.source_name or "chrome_clipper",
            source_job_id=ext_id,
            original_job_url=url,
            application_url=payload.application_url,
            published_at=datetime.now(timezone.utc),
        )
        outcome = await self.upsert_normalized_job(normalized)
        if outcome == "deduplicated":
            dup = await self.repo.get_by_dedup_hash_or_url(
                compute_dedup_hash(normalized.company_name, normalized.title, normalized.location),
                url,
            )
            if dup:
                if len(normalized.description) > len(dup.description or ""):
                    dup.description = normalized.description
                if normalized.required_skills:
                    dup.required_skills = normalized.required_skills
                dup.location = normalized.location or dup.location
                dup.country = normalized.country or dup.country
                dup.city = normalized.city or dup.city
                dup.workplace_type = normalized.workplace_type
                dup.application_url = normalized.application_url
                dup.salary_min = normalized.salary_min or dup.salary_min
                dup.salary_max = normalized.salary_max or dup.salary_max
                dup.salary_currency = normalized.salary_currency or dup.salary_currency
                dup.last_verified_at = datetime.now(timezone.utc)
        await self.db.commit()
        existing = await self.repo.get_by_source_and_external_id(
            normalized.source_name, normalized.source_job_id
        )
        if existing:
            return existing
        dup = await self.repo.get_by_dedup_hash_or_url(
            compute_dedup_hash(normalized.company_name, normalized.title, normalized.location),
            url,
        )
        if dup:
            return dup
        raise HTTPException(status_code=500, detail="Imported job could not be retrieved.")

    async def verify_expired_jobs(self, stale_days: int = 30) -> int:
        cutoff = datetime.now(timezone.utc) - timedelta(days=stale_days)
        res = await self.db.execute(
            select(Job).where(Job.status == JobStatus.ACTIVE, Job.last_verified_at < cutoff)
        )
        stale_jobs = list(res.scalars().all())
        for job in stale_jobs:
            job.status = JobStatus.EXPIRED
        if stale_jobs:
            await self.db.commit()
        return len(stale_jobs)

    async def search_jobs(self, filters: JobSearchFilters) -> tuple[list[Job], int]:
        return await self.repo.search_jobs(filters)

    async def get_job(self, job_id: str) -> Job:
        job = await self.repo.get_job_by_id(job_id)
        if not job:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Job not found.")
        return job

    async def save_job_for_user(self, user_id: str, job_id: str) -> None:
        await self.get_job(job_id)
        profile = await CandidateService(self.db).get_or_create_profile(user_id)
        await self.repo.save_job(profile.id, job_id)
        await self.db.commit()

    async def unsave_job_for_user(self, user_id: str, job_id: str) -> None:
        profile = await CandidateService(self.db).get_or_create_profile(user_id)
        await self.repo.unsave_job(profile.id, job_id)
        await self.db.commit()

    async def list_saved_jobs_for_user(self, user_id: str) -> list[Job]:
        profile = await CandidateService(self.db).get_or_create_profile(user_id)
        return await self.repo.list_saved_jobs(profile.id)
