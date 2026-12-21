from app.ai.ollama_client import OllamaClient
from app.ai.prompts.candidate_profiling import (
    CANDIDATE_PROFILING_SYSTEM_PROMPT,
    build_candidate_profiling_prompt,
)
from app.ai.prompts.resume_extraction import (
    RESUME_EXTRACTION_SYSTEM_PROMPT,
    build_resume_extraction_prompt,
)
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
