import hashlib
import math
import re
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.ollama_client import AIServiceError
from app.ai.service import AIService
from app.core.config import get_settings
from app.models.candidate import CandidatePreferences, CandidateProfile
from app.models.job import Job, JobStatus
from app.models.matching import CandidateEmbedding, JobEmbedding, JobMatch
from app.schemas.matching import MatchWeights
from app.services.candidate_service import CandidateService

settings = get_settings()

COUNTRY_CODE_TO_NAME = {
    "IN": "India",
    "US": "United States",
    "UK": "United Kingdom",
    "CA": "Canada",
    "DE": "Germany",
    "NL": "Netherlands",
    "AU": "Australia",
    "SG": "Singapore",
    "AE": "UAE",
    "REMOTE": "Worldwide Remote",
}


def cosine_similarity(a: list[float], b: list[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a))
    norm_b = math.sqrt(sum(y * y for y in b))
    if norm_a == 0 or norm_b == 0:
        return 0.0
    return max(0.0, min(1.0, dot / (norm_a * norm_b)))


def _tokenize(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9\+\#\.]{2,}", text.lower()))


class MatchingService:
    def __init__(self, db: AsyncSession, ai_service: AIService | None = None) -> None:
        self.db = db
        self.ai_service = ai_service or AIService()
        self.candidate_service = CandidateService(db)

    def default_weights(self) -> MatchWeights:
        return MatchWeights(
            skills=settings.MATCH_WEIGHT_SKILLS,
            experience=settings.MATCH_WEIGHT_EXPERIENCE,
            role=settings.MATCH_WEIGHT_ROLE,
            education=settings.MATCH_WEIGHT_EDUCATION,
            location=settings.MATCH_WEIGHT_LOCATION,
            other=settings.MATCH_WEIGHT_OTHER,
        )

    async def get_or_create_job_embedding(self, job: Job) -> list[float] | None:
        text = f"{job.title}\n{job.company_name}\n{', '.join(job.required_skills)}\n{job.description[:4000]}"
        content_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
        existing = (
            await self.db.execute(select(JobEmbedding).where(JobEmbedding.job_id == job.id))
        ).scalar_one_or_none()
        if existing and existing.content_hash == content_hash and existing.embedding:
            return existing.embedding

        try:
            vec = await self.ai_service.create_embedding(text)
        except AIServiceError:
            return existing.embedding if existing else None

        if existing:
            existing.embedding = vec
            existing.model_name = self.ai_service.client.embed_model
            existing.content_hash = content_hash
        else:
            self.db.add(
                JobEmbedding(
                    job_id=job.id,
                    model_name=self.ai_service.client.embed_model,
                    embedding=vec,
                    content_hash=content_hash,
                )
            )
        await self.db.flush()
        return vec

    async def get_or_create_candidate_embedding(self, profile: CandidateProfile) -> list[float] | None:
        text = (
            f"{profile.headline or ''}\n"
            f"Skills: {', '.join(profile.technical_skills + profile.soft_skills)}\n"
            f"Roles: {', '.join(profile.preferred_roles)}\n"
            f"{profile.summary or ''}"
        ).strip()
        if len(text) < 10:
            return None

        content_hash = hashlib.sha256(text.encode("utf-8")).hexdigest()
        existing = (
            await self.db.execute(
                select(CandidateEmbedding).where(CandidateEmbedding.candidate_id == profile.id)
            )
        ).scalar_one_or_none()
        if existing and existing.content_hash == content_hash and existing.embedding:
            return existing.embedding

        try:
            vec = await self.ai_service.create_embedding(text)
        except AIServiceError:
            return existing.embedding if existing else None

        if existing:
            existing.embedding = vec
            existing.model_name = self.ai_service.client.embed_model
            existing.content_hash = content_hash
        else:
            self.db.add(
                CandidateEmbedding(
                    candidate_id=profile.id,
                    model_name=self.ai_service.client.embed_model,
                    embedding=vec,
                    content_hash=content_hash,
                )
            )
        await self.db.flush()
        return vec

    async def score_job_for_candidate(
        self,
        profile: CandidateProfile,
        prefs: CandidatePreferences,
        job: Job,
        weights: MatchWeights | None = None,
        use_embeddings: bool = True,
    ) -> JobMatch:
        w = weights or self.default_weights()
        total_w = w.skills + w.experience + w.role + w.education + w.location + w.other
        norm_factor = 1.0 / total_w if total_w > 0 else 1.0

        # 1. Skills matching
        cand_skills = {s.strip().lower(): s.strip() for s in (profile.technical_skills + profile.soft_skills) if s.strip()}
        job_skills_raw = list(dict.fromkeys((job.required_skills or []) + (job.preferred_skills or [])))
        matching_skills: list[str] = []
        missing_skills: list[str] = []
        for js in job_skills_raw:
            if js.strip().lower() in cand_skills:
                matching_skills.append(js)
            else:
                missing_skills.append(js)

        if job_skills_raw:
            skills_score = (len(matching_skills) / len(job_skills_raw)) * 100.0
        else:
            # Fallback to keyword overlap in description
            desc_tokens = _tokenize(job.description)
            overlap = sum(1 for sk in cand_skills if sk in desc_tokens)
            skills_score = min(100.0, overlap * 20.0) if cand_skills else 50.0

        # 2. Experience compatibility
        cand_exp = profile.total_experience_years
        if cand_exp is None:
            experience_score = 50.0
            exp_compat = "Experience years not specified in profile"
        elif job.experience_min_years is not None:
            if cand_exp >= job.experience_min_years:
                experience_score = 100.0
                exp_compat = f"Meets minimum {job.experience_min_years:g} yrs ({cand_exp:g} yrs)"
            else:
                ratio = max(0.0, cand_exp / max(job.experience_min_years, 0.5))
                experience_score = round(ratio * 85.0, 1)
                exp_compat = f"Below {job.experience_min_years:g} yrs requirement ({cand_exp:g} yrs)"
        else:
            experience_score = 80.0
            exp_compat = f"{cand_exp:g} yrs experience"

        # 3. Role & semantic similarity
        semantic_sim: float | None = None
        if use_embeddings:
            cand_vec = await self.get_or_create_candidate_embedding(profile)
            job_vec = await self.get_or_create_job_embedding(job)
            if cand_vec and job_vec:
                semantic_sim = round(cosine_similarity(cand_vec, job_vec), 4)

        role_tokens = _tokenize(" ".join(profile.preferred_roles) + " " + (profile.headline or ""))
        title_tokens = _tokenize(job.title)
        lexical_role = (len(role_tokens & title_tokens) / len(title_tokens)) if title_tokens and role_tokens else 0.4
        if semantic_sim is not None:
            role_score = round((0.6 * semantic_sim + 0.4 * lexical_role) * 100.0, 1)
        else:
            role_score = round(lexical_role * 100.0, 1)

        # 4. Education
        if job.education_requirements:
            education_score = 90.0 if profile.education else 50.0
        else:
            education_score = 85.0 if profile.education else 70.0

        # 5. Location & workplace preferences
        pref_country_names = {
            COUNTRY_CODE_TO_NAME.get(c.upper(), c).lower() for c in (prefs.preferred_countries or [])
        }
        job_country = (job.country or "").lower()
        country_match = (
            not pref_country_names
            or job_country in pref_country_names
            or ("worldwide remote" in pref_country_names and job.workplace_type == "remote")
        )
        workplace_match = (
            not prefs.workplace_types
            or job.workplace_type in prefs.workplace_types
        )
        if country_match and workplace_match:
            location_score = 100.0
            loc_compat = f"Matches target market & {job.workplace_type.replace('_', '-')} preference"
        elif country_match or workplace_match or prefs.open_to_relocation:
            location_score = 70.0
            loc_compat = "Partial match (relocation or workplace flexibility)"
        else:
            location_score = 25.0
            loc_compat = f"Outside preferred countries/workplace ({job.location or job.country or 'Unknown'})"

        # 6. Other requirements (salary, employment type, visa sponsorship)
        other_parts: list[float] = []
        if not prefs.employment_types or job.employment_type in prefs.employment_types:
            other_parts.append(100.0)
        else:
            other_parts.append(30.0)

        if prefs.expected_salary_min and job.salary_max:
            other_parts.append(100.0 if job.salary_max >= prefs.expected_salary_min else 40.0)
        else:
            other_parts.append(75.0)

        if prefs.requires_visa_sponsorship:
            if job.visa_sponsorship is True:
                other_parts.append(100.0)
            elif job.visa_sponsorship is False:
                other_parts.append(10.0)
            else:
                other_parts.append(60.0)
        else:
            other_parts.append(90.0)

        other_score = round(sum(other_parts) / len(other_parts), 1)

        overall = round(
            norm_factor
            * (
                skills_score * w.skills
                + experience_score * w.experience
                + role_score * w.role
                + education_score * w.education
                + location_score * w.location
                + other_score * w.other
            ),
            1,
        )

        reasons: list[str] = []
        if matching_skills:
            reasons.append(f"Matches {len(matching_skills)} key skills: {', '.join(matching_skills[:5])}")
        if missing_skills:
            reasons.append(f"Missing skills to review: {', '.join(missing_skills[:3])}")
        if semantic_sim is not None and semantic_sim >= 0.65:
            reasons.append(f"Strong semantic alignment ({semantic_sim:.2f})")
        reasons.append(loc_compat)

        existing_match = (
            await self.db.execute(
                select(JobMatch).where(
                    JobMatch.candidate_id == profile.id,
                    JobMatch.job_id == job.id,
                )
            )
        ).scalar_one_or_none()

        if existing_match:
            match_obj = existing_match
        else:
            match_obj = JobMatch(candidate_id=profile.id, job_id=job.id)
            self.db.add(match_obj)

        match_obj.overall_score = overall
        match_obj.skills_score = round(skills_score, 1)
        match_obj.experience_score = round(experience_score, 1)
        match_obj.role_score = round(role_score, 1)
        match_obj.education_score = round(education_score, 1)
        match_obj.location_score = round(location_score, 1)
        match_obj.other_score = round(other_score, 1)
        match_obj.semantic_similarity = semantic_sim
        match_obj.matching_skills = matching_skills
        match_obj.missing_skills = missing_skills
        match_obj.experience_compatibility = exp_compat
        match_obj.location_compatibility = loc_compat
        match_obj.recommendation_reasons = reasons
        match_obj.weights_used = w.model_dump()
        match_obj.disclaimer = (
            "Match score indicates profile-to-listing relevance only, not hiring probability."
        )
        await self.db.flush()
        return match_obj

    async def compute_recommended_jobs(
        self, user_id: str, limit: int = 20, use_embeddings: bool = True
    ) -> list[JobMatch]:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        prefs = await self.candidate_service.get_or_create_preferences(user_id)

        jobs = list(
            (
                await self.db.execute(
                    select(Job).where(Job.status == JobStatus.ACTIVE).order_by(Job.published_at.desc()).limit(100)
                )
            )
            .scalars()
            .all()
        )
        matches: list[JobMatch] = []
        for job in jobs:
            m = await self.score_job_for_candidate(
                profile, prefs, job, use_embeddings=use_embeddings
            )
            m.job = job
            matches.append(m)

        await self.db.commit()
        matches.sort(key=lambda x: x.overall_score, reverse=True)
        return matches[:limit]

    async def match_single_job(
        self,
        user_id: str,
        job_id: str,
        weights: MatchWeights | None = None,
        use_embeddings: bool = True,
    ) -> JobMatch:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        prefs = await self.candidate_service.get_or_create_preferences(user_id)
        job = (await self.db.execute(select(Job).where(Job.id == job_id))).scalar_one_or_none()
        if not job:
            from fastapi import HTTPException
            raise HTTPException(status_code=404, detail="Job not found.")

        match_obj = await self.score_job_for_candidate(
            profile, prefs, job, weights=weights, use_embeddings=use_embeddings
        )
        match_obj.job = job
        await self.db.commit()
        return match_obj
