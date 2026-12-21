from datetime import datetime, timezone
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.resume import CandidateSkill, Resume, ResumeExtraction, Skill


class ResumeRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create_resume(self, resume: Resume) -> Resume:
        self.db.add(resume)
        await self.db.flush()
        return resume

    async def list_by_candidate(self, candidate_id: str) -> list[Resume]:
        result = await self.db.execute(
            select(Resume)
            .options(selectinload(Resume.extraction))
            .where(Resume.candidate_id == candidate_id, Resume.deleted_at.is_(None))
            .order_by(Resume.created_at.desc())
        )
        return list(result.scalars().all())

    async def get_by_id_for_candidate(self, resume_id: str, candidate_id: str) -> Resume | None:
        result = await self.db.execute(
            select(Resume)
            .options(selectinload(Resume.extraction))
            .where(
                Resume.id == resume_id,
                Resume.candidate_id == candidate_id,
                Resume.deleted_at.is_(None),
            )
        )
        return result.scalar_one_or_none()

    async def get_extraction_by_resume_id(self, resume_id: str) -> ResumeExtraction | None:
        result = await self.db.execute(
            select(ResumeExtraction).where(ResumeExtraction.resume_id == resume_id)
        )
        return result.scalar_one_or_none()

    async def soft_delete(self, resume: Resume) -> None:
        resume.deleted_at = datetime.now(timezone.utc)
        await self.db.flush()

    async def sync_candidate_skills(
        self, candidate_id: str, primary_skills: list[str], secondary_skills: list[str]
    ) -> None:
        """Upsert normalized Skill records and link them to candidate_skills."""
        desired: dict[str, tuple[str, str]] = {}
        for s in primary_skills:
            clean = s.strip()
            if clean:
                desired[clean.lower()] = (clean, "primary")
        for s in secondary_skills:
            clean = s.strip()
            if clean and clean.lower() not in desired:
                desired[clean.lower()] = (clean, "secondary")

        if not desired:
            return

        existing_skills_res = await self.db.execute(
            select(Skill).where(Skill.normalized_name.in_(list(desired.keys())))
        )
        skill_map = {sk.normalized_name: sk for sk in existing_skills_res.scalars().all()}

        for norm, (orig_name, _) in desired.items():
            if norm not in skill_map:
                new_skill = Skill(name=orig_name[:120], normalized_name=norm[:120], category="technical")
                self.db.add(new_skill)
                await self.db.flush()
                skill_map[norm] = new_skill

        existing_links_res = await self.db.execute(
            select(CandidateSkill).where(CandidateSkill.candidate_id == candidate_id)
        )
        existing_skill_ids = {link.skill_id for link in existing_links_res.scalars().all()}

        for norm, (_, prof_type) in desired.items():
            skill_obj = skill_map[norm]
            if skill_obj.id not in existing_skill_ids:
                self.db.add(
                    CandidateSkill(
                        candidate_id=candidate_id,
                        skill_id=skill_obj.id,
                        proficiency_type=prof_type,
                    )
                )
        await self.db.flush()
