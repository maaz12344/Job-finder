from datetime import datetime, timedelta, timezone
from fastapi import HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    generate_opaque_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.audit import AuditLog
from app.models.candidate import CandidatePreferences, CandidateProfile
from app.models.recruiter import RecruiterProfile
from app.models.user import PasswordResetToken, RefreshToken, User, UserRole
from app.repositories.candidate_repository import CandidateRepository
from app.repositories.user_repository import UserRepository
from app.schemas.auth import (
    TokenResponse,
    UserLoginRequest,
    UserRegisterRequest,
    UserResponse,
)

settings = get_settings()


class AuthService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db
        self.user_repo = UserRepository(db)
        self.candidate_repo = CandidateRepository(db)

    async def _log_event(
        self,
        action: str,
        user_id: str | None,
        resource_id: str | None = None,
        details: dict | None = None,
        ip_address: str | None = None,
    ) -> None:
        log = AuditLog(
            user_id=user_id,
            action=action,
            resource_type="auth",
            resource_id=resource_id,
            details=details,
            ip_address=ip_address,
        )
        self.db.add(log)

    async def register(
        self, payload: UserRegisterRequest, user_agent: str | None = None, ip_address: str | None = None
    ) -> TokenResponse:
        if payload.role == UserRole.ADMIN:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Admin accounts cannot be self-registered.",
            )

        existing = await self.user_repo.get_by_email(payload.email)
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email already exists.",
            )

        user = User(
            email=payload.email.lower(),
            hashed_password=hash_password(payload.password),
            full_name=payload.full_name.strip(),
            role=payload.role,
            is_active=True,
        )
        await self.user_repo.create(user)

        if user.role == UserRole.CANDIDATE:
            profile = CandidateProfile(user_id=user.id)
            await self.candidate_repo.create_profile(profile)
            prefs = CandidatePreferences(candidate_id=profile.id)
            await self.candidate_repo.create_preferences(prefs)
        elif user.role == UserRole.RECRUITER:
            recruiter = RecruiterProfile(user_id=user.id)
            self.db.add(recruiter)

        await self._log_event("user.register", user.id, user.id, {"role": user.role.value}, ip_address)
        token_response = await self._issue_tokens(user, user_agent=user_agent, ip_address=ip_address)
        await self.db.commit()
        return token_response

    async def login(
        self, payload: UserLoginRequest, user_agent: str | None = None, ip_address: str | None = None
    ) -> TokenResponse:
        user = await self.user_repo.get_by_email(payload.email)
        if not user or not verify_password(payload.password, user.hashed_password):
            await self._log_event("user.login_failed", None, None, {"email": payload.email.lower()}, ip_address)
            await self.db.commit()
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )

        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Account is deactivated.",
            )

        await self._log_event("user.login", user.id, user.id, None, ip_address)
        token_response = await self._issue_tokens(user, user_agent=user_agent, ip_address=ip_address)
        await self.db.commit()
        return token_response

    async def refresh(
        self, raw_refresh_token: str, user_agent: str | None = None, ip_address: str | None = None
    ) -> TokenResponse:
        token_hash = hash_token(raw_refresh_token)
        stored = await self.user_repo.get_refresh_token(token_hash)

        now = datetime.now(timezone.utc)
        if not stored or stored.revoked_at is not None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid or revoked refresh token.",
            )

        expires_at = stored.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if expires_at <= now:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Refresh token has expired.",
            )

        user = await self.user_repo.get_by_id(stored.user_id)
        if not user or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="User account not found or inactive.",
            )

        await self.user_repo.revoke_refresh_token(stored)
        token_response = await self._issue_tokens(user, user_agent=user_agent, ip_address=ip_address)
        await self.db.commit()
        return token_response

    async def logout(self, raw_refresh_token: str, user_id: str | None = None, ip_address: str | None = None) -> None:
        token_hash = hash_token(raw_refresh_token)
        stored = await self.user_repo.get_refresh_token(token_hash)
        if stored and stored.revoked_at is None:
            await self.user_repo.revoke_refresh_token(stored)
            await self._log_event("user.logout", user_id or stored.user_id, stored.id, None, ip_address)
            await self.db.commit()

    async def request_password_reset(self, email: str) -> str | None:
        user = await self.user_repo.get_by_email(email)
        if not user:
            return None

        raw_token = generate_opaque_token()
        reset_token = PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=datetime.now(timezone.utc)
            + timedelta(minutes=settings.PASSWORD_RESET_TOKEN_EXPIRE_MINUTES),
        )
        await self.user_repo.create_password_reset_token(reset_token)
        await self._log_event("user.password_reset_requested", user.id, reset_token.id)
        await self.db.commit()
        # In production, send via email service; returned only in development/test mode by caller if needed.
        return raw_token

    async def reset_password(self, raw_token: str, new_password: str) -> None:
        token_hash = hash_token(raw_token)
        stored = await self.user_repo.get_password_reset_token(token_hash)
        now = datetime.now(timezone.utc)

        if not stored or stored.used_at is not None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or already used password reset token.",
            )

        expires_at = stored.expires_at
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)

        if expires_at <= now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Password reset token has expired.",
            )

        user = await self.user_repo.get_by_id(stored.user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

        user.hashed_password = hash_password(new_password)
        stored.used_at = now
        await self._log_event("user.password_reset_completed", user.id, user.id)
        await self.db.commit()

    async def _issue_tokens(
        self, user: User, user_agent: str | None = None, ip_address: str | None = None
    ) -> TokenResponse:
        access_token = create_access_token(subject=user.id, role=user.role.value)
        raw_refresh = generate_opaque_token()
        refresh_record = RefreshToken(
            user_id=user.id,
            token_hash=hash_token(raw_refresh),
            expires_at=datetime.now(timezone.utc) + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS),
            user_agent=user_agent,
            ip_address=ip_address,
        )
        await self.user_repo.create_refresh_token(refresh_record)

        return TokenResponse(
            access_token=access_token,
            refresh_token=raw_refresh,
            expires_in=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
            user=UserResponse.model_validate(user),
        )
