from sqlalchemy import and_, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.job import Company, CompanyJobBoard, Job, JobSource, JobStatus, SavedJob
from app.schemas.job import JobSearchFilters


class JobRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_or_create_company(
        self,
        name: str,
        website: str | None = None,
        career_page_url: str | None = None,
        country: str | None = None,
    ) -> Company:
        norm = " ".join(name.strip().lower().split())
        res = await self.db.execute(select(Company).where(Company.normalized_name == norm))
        company = res.scalar_one_or_none()
        if company:
            return company
        company = Company(
            name=name.strip(),
            normalized_name=norm,
            website=website,
            career_page_url=career_page_url,
            country=country,
        )
        self.db.add(company)
        await self.db.flush()
        return company

    async def get_by_source_and_external_id(self, source_name: str, source_job_id: str) -> Job | None:
        res = await self.db.execute(
            select(Job).where(Job.source_name == source_name, Job.source_job_id == source_job_id)
        )
        return res.scalar_one_or_none()

    async def get_by_dedup_hash_or_url(self, dedup_hash: str, original_url: str) -> Job | None:
        conditions = [Job.dedup_hash == dedup_hash]
        if original_url:
            conditions.append(Job.original_job_url == original_url)
        res = await self.db.execute(select(Job).where(or_(*conditions)).limit(1))
        return res.scalar_one_or_none()

    async def get_job_by_id(self, job_id: str) -> Job | None:
        res = await self.db.execute(select(Job).where(Job.id == job_id))
        return res.scalar_one_or_none()

    async def search_jobs(self, filters: JobSearchFilters) -> tuple[list[Job], int]:
        conditions = [Job.status == JobStatus.ACTIVE]

        if filters.query:
            q = f"%{filters.query.strip().lower()}%"
            conditions.append(
                or_(
                    func.lower(Job.title).like(q),
                    func.lower(Job.company_name).like(q),
                    func.lower(Job.description).like(q),
                )
            )
        if filters.country:
            conditions.append(func.lower(Job.country) == filters.country.strip().lower())
        if filters.city:
            conditions.append(func.lower(Job.city).like(f"%{filters.city.strip().lower()}%"))
        if filters.workplace_type:
            conditions.append(Job.workplace_type == filters.workplace_type)
        if filters.employment_type:
            conditions.append(Job.employment_type == filters.employment_type)
        if filters.company:
            conditions.append(func.lower(Job.company_name).like(f"%{filters.company.strip().lower()}%"))
        if filters.salary_min is not None:
            conditions.append(or_(Job.salary_max >= filters.salary_min, Job.salary_min >= filters.salary_min))
        if filters.visa_sponsorship is not None:
            conditions.append(Job.visa_sponsorship.is_(filters.visa_sponsorship))

        where_clause = and_(*conditions)
        count_res = await self.db.execute(select(func.count(Job.id)).where(where_clause))
        total = int(count_res.scalar_one() or 0)

        order_col = Job.published_at.desc() if filters.sort_by == "published_at" else Job.created_at.desc()
        stmt = (
            select(Job)
            .where(where_clause)
            .order_by(order_col, Job.created_at.desc())
            .offset((filters.page - 1) * filters.page_size)
            .limit(filters.page_size)
        )
        items = list((await self.db.execute(stmt)).scalars().all())

        if filters.skill:
            skill_q = filters.skill.strip().lower()
            items = [
                j
                for j in items
                if any(skill_q in s.lower() for s in (j.required_skills or []))
                or skill_q in j.description.lower()
            ]
            total = len(items)

        return items, total

    async def save_job(self, candidate_id: str, job_id: str) -> SavedJob:
        res = await self.db.execute(
            select(SavedJob).where(SavedJob.candidate_id == candidate_id, SavedJob.job_id == job_id)
        )
        existing = res.scalar_one_or_none()
        if existing:
            return existing
        saved = SavedJob(candidate_id=candidate_id, job_id=job_id)
        self.db.add(saved)
        await self.db.flush()
        return saved

    async def unsave_job(self, candidate_id: str, job_id: str) -> None:
        res = await self.db.execute(
            select(SavedJob).where(SavedJob.candidate_id == candidate_id, SavedJob.job_id == job_id)
        )
        existing = res.scalar_one_or_none()
        if existing:
            await self.db.delete(existing)
            await self.db.flush()

    async def list_saved_jobs(self, candidate_id: str) -> list[Job]:
        res = await self.db.execute(
            select(Job)
            .join(SavedJob, SavedJob.job_id == Job.id)
            .where(SavedJob.candidate_id == candidate_id)
            .order_by(SavedJob.created_at.desc())
        )
        return list(res.scalars().all())

    async def list_job_sources(self) -> list[JobSource]:
        return list((await self.db.execute(select(JobSource).order_by(JobSource.name))).scalars().all())

    async def list_company_boards(self) -> list[CompanyJobBoard]:
        return list((await self.db.execute(select(CompanyJobBoard))).scalars().all())
