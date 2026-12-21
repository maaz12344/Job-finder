from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.candidate import CandidatePreferences, CandidateProfile
from app.models.country import SupportedCountry


class CandidateRepository:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def get_profile_by_user_id(self, user_id: str) -> CandidateProfile | None:
        result = await self.db.execute(
            select(CandidateProfile).where(CandidateProfile.user_id == user_id)
        )
        return result.scalar_one_or_none()

    async def create_profile(self, profile: CandidateProfile) -> CandidateProfile:
        self.db.add(profile)
        await self.db.flush()
        return profile

    async def get_preferences_by_candidate_id(self, candidate_id: str) -> CandidatePreferences | None:
        result = await self.db.execute(
            select(CandidatePreferences).where(CandidatePreferences.candidate_id == candidate_id)
        )
        return result.scalar_one_or_none()

    async def create_preferences(self, preferences: CandidatePreferences) -> CandidatePreferences:
        self.db.add(preferences)
        await self.db.flush()
        return preferences

    async def list_active_countries(self) -> list[SupportedCountry]:
        result = await self.db.execute(
            select(SupportedCountry).where(SupportedCountry.is_active.is_(True)).order_by(SupportedCountry.name)
        )
        return list(result.scalars().all())
