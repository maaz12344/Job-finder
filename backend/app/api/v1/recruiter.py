from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.collectors.base import compute_dedup_hash
from app.core.database import get_db
from app.models.application import Application, ApplicationEvent, ApplicationStatus
from app.models.audit import AuditLog
from app.models.candidate import CandidateProfile
from app.models.job import Company, Job, JobStatus
from app.models.recruiter import RecruiterProfile
from app.models.user import User, UserRole
from app.schemas.job import JobResponse

router = APIRouter(prefix="/recruiter", tags=["Recruiter Portal"])


class CompanyProfileUpdate(BaseModel):
    name: str = Field(min_length=2, max_length=255)
    website: str | None = None
    career_page_url: str | None = None
    country: str | None = None
    description: str | None = None


class RecruiterJobCreate(BaseModel):
    title: str = Field(min_length=2, max_length=255)
    description: str = Field(min_length=10)
    country: str | None = None
    city: str | None = None
    workplace_type: str = "hybrid"
    employment_type: str = "full_time"
    salary_min: int | None = None
    salary_max: int | None = None
    salary_currency: str | None = "USD"
    required_skills: list[str] = Field(default_factory=list)
    experience_min_years: float | None = None
    visa_sponsorship: bool | None = None
    application_url: str | None = None


class ApplicationStatusUpdate(BaseModel):
    status: str


async def _get_or_create_recruiter_company(db: AsyncSession, user: User) -> tuple[RecruiterProfile, Company]:
    rec = (
        await db.execute(select(RecruiterProfile).where(RecruiterProfile.user_id == user.id))
    ).scalar_one_or_none()
    if not rec:
        rec = RecruiterProfile(user_id=user.id, company_name=f"{user.full_name}'s Company")
        db.add(rec)
        await db.flush()

    company_name = rec.company_name or f"{user.full_name}'s Company"
    norm = " ".join(company_name.strip().lower().split())
    company = (
        await db.execute(select(Company).where(Company.normalized_name == norm))
    ).scalar_one_or_none()
    if not company:
        company = Company(name=company_name, normalized_name=norm, country="United States")
        db.add(company)
        await db.flush()
    return rec, company


@router.get("/company")
async def get_company(
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    await db.commit()
    return {
        "id": company.id,
        "owner_user_id": current_user.id,
        "name": company.name,
        "website": company.website,
        "career_page_url": company.career_page_url,
        "country": company.country,
        "description": company.description,
        "created_at": company.created_at,
        "updated_at": company.updated_at,
    }


@router.put("/company")
async def update_company(
    payload: CompanyProfileUpdate,
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    rec, company = await _get_or_create_recruiter_company(db, current_user)
    company.name = payload.name.strip()
    company.normalized_name = " ".join(payload.name.strip().lower().split())
    company.website = payload.website
    company.career_page_url = payload.career_page_url
    company.country = payload.country
    company.description = payload.description
    rec.company_name = company.name
    db.add(
        AuditLog(
            user_id=current_user.id,
            action="recruiter.company_updated",
            resource_type="company",
            resource_id=company.id,
        )
    )
    await db.commit()
    return {
        "id": company.id,
        "owner_user_id": current_user.id,
        "name": company.name,
        "website": company.website,
        "career_page_url": company.career_page_url,
        "country": company.country,
        "description": company.description,
        "created_at": company.created_at,
        "updated_at": company.updated_at,
    }


@router.get("/jobs", response_model=list[JobResponse])
async def list_recruiter_jobs(
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[JobResponse]:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    jobs = (
        await db.execute(select(Job).where(Job.company_id == company.id).order_by(Job.created_at.desc()))
    ).scalars().all()
    return [JobResponse.model_validate(j) for j in jobs]


@router.post("/jobs", response_model=JobResponse, status_code=201)
async def publish_recruiter_job(
    payload: RecruiterJobCreate,
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    location = ", ".join(p for p in [payload.city, payload.country] if p) or "Remote"
    now = datetime.now(timezone.utc)
    job = Job(
        company_id=company.id,
        title=payload.title,
        normalized_title=" ".join(payload.title.strip().lower().split()),
        company_name=company.name,
        description=payload.description,
        location=location,
        country=payload.country or company.country,
        city=payload.city,
        salary_min=payload.salary_min,
        salary_max=payload.salary_max,
        salary_currency=payload.salary_currency,
        employment_type=payload.employment_type,
        workplace_type=payload.workplace_type,
        required_skills=payload.required_skills,
        experience_min_years=payload.experience_min_years,
        visa_sponsorship=payload.visa_sponsorship,
        source_name="direct_recruiter",
        source_job_id=f"rec-{now.timestamp()}",
        original_job_url=payload.application_url or company.career_page_url or "https://globalhire.ai/jobs",
        application_url=payload.application_url or company.career_page_url or "https://globalhire.ai/jobs",
        published_at=now,
        last_verified_at=now,
        status=JobStatus.ACTIVE,
        dedup_hash=compute_dedup_hash(company.name, payload.title, location),
    )
    db.add(job)
    await db.commit()
    await db.refresh(job)
    return JobResponse.model_validate(job)


@router.post("/jobs/{job_id}/toggle", response_model=JobResponse)
async def toggle_recruiter_job(
    job_id: str,
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> JobResponse:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    job = (
        await db.execute(select(Job).where(Job.id == job_id, Job.company_id == company.id))
    ).scalar_one_or_none()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found.")
    job.status = JobStatus.CLOSED if job.status == JobStatus.ACTIVE else JobStatus.ACTIVE
    await db.commit()
    await db.refresh(job)
    return JobResponse.model_validate(job)


@router.get("/applications")
async def list_company_applications(
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> list[dict]:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    rows = (
        await db.execute(
            select(Application, Job, CandidateProfile, User)
            .join(Job, Application.job_id == Job.id)
            .join(CandidateProfile, Application.candidate_id == CandidateProfile.id)
            .join(User, CandidateProfile.user_id == User.id)
            .where(
                Job.company_id == company.id,
                Application.status.notin_([ApplicationStatus.DRAFT, ApplicationStatus.AWAITING_APPROVAL]),
            )
            .order_by(Application.created_at.desc())
        )
    ).all()
    return [
        {
            "id": app.id,
            "job_id": job.id,
            "job_title": job.title,
            "candidate_name": cand_user.full_name,
            "candidate_email": cand_user.email,
            "candidate_headline": prof.headline,
            "candidate_skills": prof.technical_skills,
            "candidate_experience_years": prof.total_experience_years,
            "channel": app.channel,
            "status": app.status.value,
            "cover_letter_text": app.cover_letter_text,
            "applied_at": app.applied_at,
            "updated_at": app.updated_at,
        }
        for app, job, prof, cand_user in rows
    ]


@router.put("/applications/{application_id}/status")
async def update_application_status(
    application_id: str,
    payload: ApplicationStatusUpdate,
    current_user: User = Depends(require_roles(UserRole.RECRUITER, UserRole.ADMIN)),
    db: AsyncSession = Depends(get_db),
) -> dict:
    _, company = await _get_or_create_recruiter_company(db, current_user)
    app_obj = (
        await db.execute(
            select(Application)
            .join(Job, Application.job_id == Job.id)
            .where(Application.id == application_id, Job.company_id == company.id)
        )
    ).scalar_one_or_none()
    if not app_obj:
        raise HTTPException(status_code=404, detail="Application not found.")
    try:
        new_status = ApplicationStatus(payload.status)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail="Invalid application status.") from exc
    prev = app_obj.status.value
    app_obj.status = new_status
    db.add(
        ApplicationEvent(
            application_id=app_obj.id,
            event_type="recruiter.status_updated",
            from_status=prev,
            to_status=new_status.value,
        )
    )
    await db.commit()
    return {"message": "Status updated.", "status": new_status.value}
