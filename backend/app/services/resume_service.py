from pathlib import Path
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.ext.asyncio import AsyncSession

from app.ai.ollama_client import AIServiceError
from app.ai.service import AIService
from app.core.config import get_settings
from app.models.audit import AuditLog
from app.models.resume import Resume, ResumeExtraction
from app.repositories.resume_repository import ResumeRepository
from app.schemas.resume import ResumeProfileConfirmRequest
from app.services.candidate_service import CandidateService
from app.utils.document_extractor import extract_text_from_file

settings = get_settings()

ALLOWED_EXTENSIONS = {"pdf", "docx"}
ALLOWED_CONTENT_TYPES = {
    "application/pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    "application/octet-stream",  # some clients send generic binary MIME
}


class ResumeService:
    def __init__(self, db: AsyncSession, ai_service: AIService | None = None) -> None:
        self.db = db
        self.repo = ResumeRepository(db)
        self.candidate_service = CandidateService(db)
        self.ai_service = ai_service or AIService()

    async def upload_resume(self, user_id: str, file: UploadFile) -> Resume:
        if not file.filename:
            raise HTTPException(status_code=400, detail="Filename is required.")

        ext = Path(file.filename).suffix.lower().lstrip(".")
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only PDF and DOCX files are supported.",
            )

        if file.content_type and file.content_type not in ALLOWED_CONTENT_TYPES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Unsupported file content type: {file.content_type}",
            )

        content = await file.read()
        max_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
        if len(content) == 0:
            raise HTTPException(status_code=400, detail="Uploaded file is empty.")
        if len(content) > max_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
            )

        # Magic-byte validation: PDF starts with %PDF, DOCX is a ZIP archive (PK)
        if ext == "pdf" and not content.startswith(b"%PDF"):
            raise HTTPException(status_code=400, detail="Invalid PDF file header.")
        if ext == "docx" and not content.startswith(b"PK"):
            raise HTTPException(status_code=400, detail="Invalid DOCX file header.")

        profile = await self.candidate_service.get_or_create_profile(user_id)

        user_storage_dir = Path(settings.STORAGE_PATH) / "resumes" / user_id
        user_storage_dir.mkdir(parents=True, exist_ok=True)
        safe_filename = f"{uuid.uuid4()}.{ext}"
        dest_path = user_storage_dir / safe_filename
        dest_path.write_bytes(content)

        try:
            extracted_text, extraction_method = extract_text_from_file(dest_path, ext)
        except Exception as exc:
            dest_path.unlink(missing_ok=True)
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Failed to extract text from resume: {exc}",
            ) from exc

        existing = await self.repo.list_by_candidate(profile.id)
        resume = Resume(
            candidate_id=profile.id,
            original_filename=Path(file.filename).name[:255],
            stored_path=str(dest_path),
            content_type=file.content_type or "application/octet-stream",
            file_size_bytes=len(content),
            file_extension=ext,
            extracted_text=extracted_text,
            extraction_method=extraction_method,
            is_primary=len(existing) == 0,
        )
        await self.repo.create_resume(resume)
        self.db.add(
            AuditLog(
                user_id=user_id,
                action="resume.upload",
                resource_type="resume",
                resource_id=resume.id,
                details={"filename": resume.original_filename, "method": extraction_method},
            )
        )
        await self.db.commit()
        return await self.get_resume(user_id, resume.id)

    async def list_resumes(self, user_id: str) -> list[Resume]:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        return await self.repo.list_by_candidate(profile.id)

    async def get_resume(self, user_id: str, resume_id: str) -> Resume:
        profile = await self.candidate_service.get_or_create_profile(user_id)
        resume = await self.repo.get_by_id_for_candidate(resume_id, profile.id)
        if not resume:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Resume not found.")
        return resume

    async def analyze_resume(self, user_id: str, resume_id: str) -> ResumeExtraction:
        resume = await self.get_resume(user_id, resume_id)
        if not resume.extracted_text or len(resume.extracted_text.strip()) < 20:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Resume has insufficient extracted text for AI analysis.",
            )

        try:
            structured = await self.ai_service.extract_resume_information(resume.extracted_text)
            ai_profile = await self.ai_service.build_candidate_profile(structured)
        except AIServiceError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Local Ollama AI service error: {exc}",
            ) from exc

        extraction = await self.repo.get_extraction_by_resume_id(resume.id)
        if extraction:
            extraction.model_used = self.ai_service.client.model
            extraction.status = "completed"
            extraction.structured_data = structured.model_dump()
            extraction.ai_profile = ai_profile.model_dump()
            extraction.is_confirmed_by_candidate = False
            extraction.error_message = None
        else:
            extraction = ResumeExtraction(
                resume_id=resume.id,
                model_used=self.ai_service.client.model,
                status="completed",
                structured_data=structured.model_dump(),
                ai_profile=ai_profile.model_dump(),
                is_confirmed_by_candidate=False,
            )
            self.db.add(extraction)

        await self.db.commit()
        await self.db.refresh(extraction)
        return extraction

    async def confirm_and_apply_profile(
        self, user_id: str, resume_id: str, payload: ResumeProfileConfirmRequest
    ) -> ResumeExtraction:
        resume = await self.get_resume(user_id, resume_id)
        profile = await self.candidate_service.get_or_create_profile(user_id)

        if payload.headline is not None:
            profile.headline = payload.headline
        if payload.summary is not None:
            profile.summary = payload.summary
        if payload.phone is not None:
            profile.phone = payload.phone
        if payload.total_experience_years is not None:
            profile.total_experience_years = payload.total_experience_years
        profile.technical_skills = payload.technical_skills
        profile.soft_skills = payload.soft_skills
        profile.education = payload.education
        profile.experience = payload.experience
        profile.certifications = payload.certifications
        profile.projects = payload.projects
        profile.preferred_roles = payload.preferred_roles

        await self.repo.sync_candidate_skills(
            candidate_id=profile.id,
            primary_skills=payload.technical_skills,
            secondary_skills=payload.soft_skills,
        )

        extraction = await self.repo.get_extraction_by_resume_id(resume.id)
        if not extraction:
            extraction = ResumeExtraction(
                resume_id=resume.id,
                model_used="manual",
                status="completed",
                structured_data=payload.model_dump(),
                ai_profile={},
                is_confirmed_by_candidate=True,
            )
            self.db.add(extraction)
        else:
            extraction.structured_data = {**extraction.structured_data, **payload.model_dump()}
            extraction.is_confirmed_by_candidate = True

        await self.db.commit()
        await self.db.refresh(extraction)
        return extraction

    async def delete_resume(self, user_id: str, resume_id: str) -> None:
        resume = await self.get_resume(user_id, resume_id)
        stored = Path(resume.stored_path)
        stored.unlink(missing_ok=True)
        await self.repo.soft_delete(resume)
        self.db.add(
            AuditLog(
                user_id=user_id,
                action="resume.delete",
                resource_type="resume",
                resource_id=resume.id,
            )
        )
        await self.db.commit()
