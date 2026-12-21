from app.ai.ollama_client import OllamaClient
from app.ai.prompts.application_content import (
    COVER_LETTER_SYSTEM_PROMPT,
    EMAIL_GENERATION_SYSTEM_PROMPT,
    build_application_email_prompt,
    build_cover_letter_prompt,
)
from app.ai.prompts.candidate_profiling import (
    CANDIDATE_PROFILING_SYSTEM_PROMPT,
    build_candidate_profiling_prompt,
)
from app.ai.prompts.interview_prep import (
    INTERVIEW_FEEDBACK_SYSTEM_PROMPT,
    INTERVIEW_PREP_SYSTEM_PROMPT,
    build_interview_feedback_prompt,
    build_interview_prep_prompt,
)
from app.ai.prompts.resume_extraction import (
    RESUME_EXTRACTION_SYSTEM_PROMPT,
    build_resume_extraction_prompt,
)
from app.schemas.application import GeneratedEmailOutput
from app.schemas.phase6 import InterviewFeedbackOutput, InterviewPrepOutput
from app.schemas.resume import AICandidateProfileOutput, ResumeStructuredData


class AIService:
    """High-level AI operations routed through the centralized OllamaClient."""

    def __init__(self, client: OllamaClient | None = None) -> None:
        self.client = client or OllamaClient()

    async def extract_resume_information(self, resume_text: str) -> ResumeStructuredData:
        prompt = build_resume_extraction_prompt(resume_text)
        return await self.client.generate_structured(
            prompt=prompt,
            response_model=ResumeStructuredData,
            system_prompt=RESUME_EXTRACTION_SYSTEM_PROMPT,
        )

    async def build_candidate_profile(
        self, structured_data: ResumeStructuredData
    ) -> AICandidateProfileOutput:
        prompt = build_candidate_profiling_prompt(structured_data.model_dump_json())
        return await self.client.generate_structured(
            prompt=prompt,
            response_model=AICandidateProfileOutput,
            system_prompt=CANDIDATE_PROFILING_SYSTEM_PROMPT,
        )

    async def create_embedding(self, text: str) -> list[float]:
        return await self.client.create_embedding(text)

    async def generate_cover_letter(
        self,
        candidate_name: str,
        candidate_summary: str,
        candidate_skills: list[str],
        experience_years: float | None,
        job_title: str,
        company_name: str,
        job_description: str,
        tone: str = "executive",
        custom_focus: str | None = None,
    ) -> str:
        prompt = build_cover_letter_prompt(
            candidate_name=candidate_name,
            candidate_summary=candidate_summary,
            candidate_skills=candidate_skills,
            experience_years=experience_years,
            job_title=job_title,
            company_name=company_name,
            job_description=job_description,
            tone=tone,
            custom_focus=custom_focus,
        )
        return await self.client.generate_text(
            prompt=prompt,
            system_prompt=COVER_LETTER_SYSTEM_PROMPT,
            json_mode=False,
            temperature=0.3,
        )

    async def generate_application_email(
        self,
        candidate_name: str,
        candidate_skills: list[str],
        job_title: str,
        company_name: str,
        cover_letter_excerpt: str,
        tone: str = "executive",
        custom_focus: str | None = None,
        job_description: str = "",
        experience_years: float | None = None,
        candidate_headline: str | None = None,
        signature_links: list[str] | None = None,
    ) -> GeneratedEmailOutput:
        prompt = build_application_email_prompt(
            candidate_name=candidate_name,
            candidate_skills=candidate_skills,
            job_title=job_title,
            company_name=company_name,
            cover_letter_excerpt=cover_letter_excerpt,
            tone=tone,
            custom_focus=custom_focus,
            job_description=job_description,
            experience_years=experience_years,
            candidate_headline=candidate_headline,
            signature_links=signature_links,
        )
        return await self.client.generate_structured(
            prompt=prompt,
            response_model=GeneratedEmailOutput,
            system_prompt=EMAIL_GENERATION_SYSTEM_PROMPT,
        )

    async def generate_interview_prep(
        self,
        job_title: str,
        company_name: str,
        job_description: str,
        candidate_skills: list[str],
    ) -> InterviewPrepOutput:
        prompt = build_interview_prep_prompt(
            job_title=job_title,
            company_name=company_name,
            job_description=job_description,
            candidate_skills=candidate_skills,
        )
        return await self.client.generate_structured(
            prompt=prompt,
            response_model=InterviewPrepOutput,
            system_prompt=INTERVIEW_PREP_SYSTEM_PROMPT,
        )

    async def evaluate_interview_answer(
        self,
        question: str,
        candidate_answer: str,
        job_title: str,
    ) -> InterviewFeedbackOutput:
        cleaned = " ".join(candidate_answer.strip().split())
        tokens = [t for t in cleaned.split(" ") if any(ch.isalnum() for ch in t)]
        if len(tokens) < 4 or len(cleaned) < 20:
            return InterviewFeedbackOutput(
                score_out_of_10=1.0,
                strengths=[
                    "No substantive strengths demonstrated — the response is too brief to evaluate."
                ],
                improvements=[
                    f"Your answer ({len(tokens)} word{'s' if len(tokens) != 1 else ''}) does not address the question.",
                    "Write at least 3–5 concrete sentences explaining your approach, trade-offs, and measurable impact.",
                ],
                improved_sample_outline=(
                    f"Context ({job_title}): State the goal and constraints in 1–2 sentences. "
                    f"Action: Walk through specific technical decisions for '{question[:70]}'. "
                    "Result: Close with concrete metrics or reliability improvements."
                ),
            )
        prompt = build_interview_feedback_prompt(
            question=question,
            candidate_answer=candidate_answer,
            job_title=job_title,
        )
        return await self.client.generate_structured(
            prompt=prompt,
            response_model=InterviewFeedbackOutput,
            system_prompt=INTERVIEW_FEEDBACK_SYSTEM_PROMPT,
        )
