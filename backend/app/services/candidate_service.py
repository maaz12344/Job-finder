from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.candidate import CandidatePreferences, CandidateProfile
from app.models.country import SupportedCountry
from app.repositories.candidate_repository import CandidateRepository
from app.schemas.candidate import CandidatePreferencesUpdate, CandidateProfileUpdate


class CandidateService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.repo = CandidateRepository(db)

    async def get_or_create_profile(self, user_id: str) -> CandidateProfile:
        profile = await self.repo.get_profile_by_user_id(user_id)
        if not profile:
            profile = CandidateProfile(user_id=user_id)
            await self.repo.create_profile(profile)
            await self.db.commit()
            await self.db.refresh(profile)
        return profile

    async def update_profile(self, user_id: str, payload: CandidateProfileUpdate) -> CandidateProfile:
        profile = await self.get_or_create_profile(user_id)
        update_data = payload.model_dump(exclude_unset=True)

        for field, value in update_data.items():
            setattr(profile, field, value)

        await self.db.commit()
        await self.db.refresh(profile)
        return profile

    async def get_or_create_preferences(self, user_id: str) -> CandidatePreferences:
        profile = await self.get_or_create_profile(user_id)
        prefs = await self.repo.get_preferences_by_candidate_id(profile.id)
        if not prefs:
            prefs = CandidatePreferences(candidate_id=profile.id)
            await self.repo.create_preferences(prefs)
            await self.db.commit()
            await self.db.refresh(prefs)
        return prefs

    async def update_preferences(
        self, user_id: str, payload: CandidatePreferencesUpdate
    ) -> CandidatePreferences:
        prefs = await self.get_or_create_preferences(user_id)
        update_data = payload.model_dump(exclude_unset=True)

        min_sal = update_data.get("expected_salary_min", prefs.expected_salary_min)
        max_sal = update_data.get("expected_salary_max", prefs.expected_salary_max)
        if min_sal is not None and max_sal is not None and min_sal > max_sal:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="expected_salary_min cannot exceed expected_salary_max.",
            )

        for field, value in update_data.items():
            setattr(prefs, field, value)

        await self.db.commit()
        await self.db.refresh(prefs)
        return prefs

    async def list_countries(self) -> list[SupportedCountry]:
        return await self.repo.list_active_countries()
