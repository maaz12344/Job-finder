from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.schemas.candidate import (
    CandidatePreferencesResponse,
    CandidatePreferencesUpdate,
    CandidateProfileResponse,
    CandidateProfileUpdate,
    CountryResponse,
)
from app.services.candidate_service import CandidateService

router = APIRouter(tags=["Candidates"])


@router.get("/candidates/me", response_model=CandidateProfileResponse)
async def get_my_profile(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CandidateProfileResponse:
    profile = await CandidateService(db).get_or_create_profile(current_user.id)
    return CandidateProfileResponse.model_validate(profile)


@router.put("/candidates/me", response_model=CandidateProfileResponse)
async def update_my_profile(
    payload: CandidateProfileUpdate,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CandidateProfileResponse:
    profile = await CandidateService(db).update_profile(current_user.id, payload)
    return CandidateProfileResponse.model_validate(profile)


@router.get("/candidates/me/preferences", response_model=CandidatePreferencesResponse)
async def get_my_preferences(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CandidatePreferencesResponse:
    prefs = await CandidateService(db).get_or_create_preferences(current_user.id)
    return CandidatePreferencesResponse.model_validate(prefs)


@router.put("/candidates/me/preferences", response_model=CandidatePreferencesResponse)
async def update_my_preferences(
    payload: CandidatePreferencesUpdate,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> CandidatePreferencesResponse:
    prefs = await CandidateService(db).update_preferences(current_user.id, payload)
    return CandidatePreferencesResponse.model_validate(prefs)


@router.get("/countries", response_model=list[CountryResponse])
async def list_supported_countries(db: AsyncSession = Depends(get_db)) -> list[CountryResponse]:
    countries = await CandidateService(db).list_countries()
    return [CountryResponse.model_validate(c) for c in countries]
