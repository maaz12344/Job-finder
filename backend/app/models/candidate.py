from sqlalchemy import Boolean, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.base import TimestampMixin, new_uuid


class CandidateProfile(Base, TimestampMixin):
    __tablename__ = "candidate_profiles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    user_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )

    headline: Mapped[str | None] = mapped_column(String(255), nullable=True)
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    phone: Mapped[str | None] = mapped_column(String(50), nullable=True)
    current_country: Mapped[str | None] = mapped_column(String(100), nullable=True)
    current_city: Mapped[str | None] = mapped_column(String(100), nullable=True)
    total_experience_years: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Structured lists stored as JSON for Phase 1; normalized skill/resume tables added in Phase 2
    technical_skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    soft_skills: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    education: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    experience: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    certifications: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    projects: Mapped[list[dict]] = mapped_column(JSON, default=list, nullable=False)
    preferred_roles: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)

    linkedin_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    github_url: Mapped[str | None] = mapped_column(String(500), nullable=True)
    portfolio_url: Mapped[str | None] = mapped_column(String(500), nullable=True)

    user: Mapped["User"] = relationship(back_populates="candidate_profile")
    preferences: Mapped["CandidatePreferences | None"] = relationship(
        back_populates="candidate", uselist=False, cascade="all, delete-orphan"
    )


class CandidatePreferences(Base, TimestampMixin):
    __tablename__ = "candidate_preferences"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=new_uuid)
    candidate_id: Mapped[str] = mapped_column(
        String(36), ForeignKey("candidate_profiles.id", ondelete="CASCADE"), unique=True, index=True, nullable=False
    )

    preferred_countries: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    preferred_cities: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    workplace_types: Mapped[list[str]] = mapped_column(JSON, default=lambda: ["remote", "hybrid"], nullable=False)
    employment_types: Mapped[list[str]] = mapped_column(JSON, default=lambda: ["full_time"], nullable=False)

    expected_salary_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    expected_salary_max: Mapped[int | None] = mapped_column(Integer, nullable=True)
    salary_currency: Mapped[str] = mapped_column(String(10), default="USD", nullable=False)

    open_to_relocation: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    requires_visa_sponsorship: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    work_authorizations: Mapped[list[str]] = mapped_column(JSON, default=list, nullable=False)
    notice_period_days: Mapped[int | None] = mapped_column(Integer, nullable=True)

    candidate: Mapped["CandidateProfile"] = relationship(back_populates="preferences")
