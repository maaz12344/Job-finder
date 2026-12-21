from datetime import datetime, timezone
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.ai.ollama_client import AIServiceError
from app.ai.service import AIService
from app.models.application import (
    Application,
    ApplicationDocument,
    ApplicationEvent,
    ApplicationStatus,
)
from app.models.job import Job
from app.models.user import User
from app.schemas.application import (
    ApplicationApproveRequest,
    ApplicationCreateRequest,
    ApplicationUpdateRequest,
)
from app.services.candidate_service import CandidateService
from app.services.email_service import EmailConnectionService


class ApplicationService:
    def __init__(self, db: AsyncSession, ai_service: AIService | None = None) -> None:
        self.db = db
        self.ai_service = ai_service or AIService()
        self.candidate_service = CandidateService(db)
        self.email_service = EmailConnectionService(db)

    async def create_application(self, user: User, payload: ApplicationCreateRequest) -> Application:
        profile = await self.candidate_service.get_or_create_profile(user.id)
        job = (await self.db.execute(select(Job).where(Job.id == payload.job_id))).scalar_one_or_none()
        if not job:
            raise HTTPException(status_code=404, detail="Job not found.")

        existing = (
            await self.db.execute(
                select(Application).where(
                    Application.candidate_id == profile.id,
                    Application.job_id == job.id,
                )
            )
        ).scalar_one_or_none()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An application for this job already exists.",
            )

        cover_letter = payload.cover_letter_text
        subject = payload.email_subject
        body = payload.email_body

        if payload.generate_with_ai:
            try:
                if not cover_letter:
                    cover_letter = await self.ai_service.generate_cover_letter(
                        candidate_name=user.full_name,
                        candidate_summary=profile.summary or "",
                        candidate_skills=profile.technical_skills,
                        experience_years=profile.total_experience_years,
                        job_title=job.title,
                        company_name=job.company_name,
                        job_description=job.description,
                    )
                if payload.channel == "email" and (not subject or not body):
                    email_out = await self.ai_service.generate_application_email(
                        candidate_name=user.full_name,
                        candidate_skills=profile.technical_skills,
                        job_title=job.title,
                        company_name=job.company_name,
                        cover_letter_excerpt=cover_letter or job.description[:500],
                    )
                    subject = subject or email_out.subject
                    body = body or email_out.body
            except AIServiceError as exc:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=f"Local Ollama AI service error: {exc}",
                ) from exc

        app_obj = Application(
            candidate_id=profile.id,
            job_id=job.id,
            resume_id=payload.resume_id,
            channel=payload.channel,
            status=ApplicationStatus.AWAITING_APPROVAL,
            application_url=job.application_url,
            email_recipient=payload.email_recipient,
            email_subject=subject or f"Application for {job.title} - {user.full_name}",
            email_body=body,
            cover_letter_text=cover_letter,
            notes=payload.notes,
        )
        self.db.add(app_obj)
        await self.db.flush()

        if cover_letter:
            self.db.add(
                ApplicationDocument(
                    application_id=app_obj.id,
                    document_type="cover_letter",
                    title=f"Cover Letter - {job.company_name}",
                    content_text=cover_letter,
                )
            )
        self.db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="application.created",
                from_status=None,
                to_status=ApplicationStatus.AWAITING_APPROVAL.value,
                details={"channel": payload.channel},
            )
        )
        await self.db.commit()
        return await self.get_application(user.id, app_obj.id)

    async def list_applications(self, user_id: str) -> list[Application]:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        res = await self.db.execute(
            select(Application)
            .options(selectinload(Application.job), selectinload(Application.events))
            .where(Application.candidate_id == profile.id)
            .order_by(Application.created_at.desc())
        )
        return list(res.scalars().all())

    async def get_application(self, user_id: str, application_id: str) -> Application:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        res = await self.db.execute(
            select(Application)
            .options(selectinload(Application.job), selectinload(Application.events))
            .where(Application.id == application_id, Application.candidate_id == profile.id)
            .execution_options(populate_existing=True)
        )
        app_obj = res.scalar_one_or_none()
        if not app_obj:
            raise HTTPException(status_code=404, detail="Application not found.")
        return app_obj

    async def update_application(
        self, user_id: str, application_id: str, payload: ApplicationUpdateRequest
    ) -> Application:
        app_obj = await self.get_application(user_id, application_id)
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(app_obj, field, value)
        self.db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="application.edited",
                from_status=app_obj.status.value,
                to_status=app_obj.status.value,
            )
        )
        await self.db.commit()
        return await self.get_application(user_id, app_obj.id)

    async def approve_application(
        self, user_id: str, application_id: str, payload: ApplicationApproveRequest
    ) -> Application:
        app_obj = await self.get_application(user_id, application_id)
        if app_obj.status == ApplicationStatus.APPLIED:
            raise HTTPException(status_code=409, detail="Application has already been submitted.")
        if app_obj.status not in {ApplicationStatus.DRAFT, ApplicationStatus.AWAITING_APPROVAL}:
            raise HTTPException(
                status_code=400,
                detail=f"Cannot approve application in '{app_obj.status.value}' status.",
            )

        prev_status = app_obj.status.value
        confirmation = "approved_for_manual_submission"

        if app_obj.channel == "email":
            if not app_obj.email_recipient or not app_obj.email_subject or not app_obj.email_body:
                raise HTTPException(
                    status_code=422,
                    detail="email_recipient, email_subject, and email_body are required before sending.",
                )
            confirmation = await self.email_service.send_authorized_email(
                user_id=user_id,
                recipient_email=app_obj.email_recipient,
                subject=app_obj.email_subject,
                body=app_obj.email_body,
                preferred_provider=payload.provider,
            )

        app_obj.status = ApplicationStatus.APPLIED
        app_obj.applied_at = datetime.now(timezone.utc)
        app_obj.submission_confirmation = confirmation
        self.db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="application.approved_and_submitted",
                from_status=prev_status,
                to_status=ApplicationStatus.APPLIED.value,
                details={"confirmation": confirmation},
            )
        )
        await self.db.commit()
        return await self.get_application(user_id, app_obj.id)

    async def reject_application(self, user_id: str, application_id: str) -> Application:
        app_obj = await self.get_application(user_id, application_id)
        prev = app_obj.status.value
        app_obj.status = ApplicationStatus.REJECTED
        self.db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="application.rejected_by_candidate",
                from_status=prev,
                to_status=ApplicationStatus.REJECTED.value,
            )
        )
        await self.db.commit()
        return await self.get_application(user_id, app_obj.id)

    async def withdraw_application(self, user_id: str, application_id: str) -> Application:
        app_obj = await self.get_application(user_id, application_id)
        prev = app_obj.status.value
        app_obj.status = ApplicationStatus.WITHDRAWN
        self.db.add(
            ApplicationEvent(
                application_id=app_obj.id,
                event_type="application.withdrawn",
                from_status=prev,
                to_status=ApplicationStatus.WITHDRAWN.value,
            )
        )
        await self.db.commit()
        return await self.get_application(user_id, app_obj.id)
