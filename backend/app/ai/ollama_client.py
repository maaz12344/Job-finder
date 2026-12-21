import json
import re
from typing import TypeVar

import httpx
import structlog
from pydantic import BaseModel, ValidationError
from tenacity import retry, retry_if_exception_type, stop_after_attempt, wait_exponential

from app.core.config import get_settings

logger = structlog.get_logger(__name__)
settings = get_settings()
T = TypeVar("T", bound=BaseModel)


class AIServiceError(Exception):
    """Raised when the local Ollama AI service is unavailable or returns invalid output."""


class OllamaClient:
    """Centralized async client for local Ollama LLM & embedding operations."""

    def __init__(
        self,
        base_url: str | None = None,
        model: str | None = None,
        embed_model: str | None = None,
        timeout_seconds: int | None = None,
    ) -> None:
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.model = model or settings.OLLAMA_MODEL
        self.embed_model = embed_model or settings.OLLAMA_EMBED_MODEL
        self.timeout = timeout_seconds or settings.OLLAMA_TIMEOUT_SECONDS

    async def check_model_availability(self) -> dict:
        """Check whether Ollama is reachable and configured models are pulled."""
        try:
            async with httpx.AsyncClient(timeout=5.0) as client:
                resp = await client.get(f"{self.base_url}/api/tags")
                resp.raise_for_status()
                tags = [m.get("name", "") for m in resp.json().get("models", [])]
                return {
                    "available": True,
                    "base_url": self.base_url,
                    "configured_model": self.model,
                    "configured_embed_model": self.embed_model,
                    "installed_models": tags,
                }
        except Exception as exc:
            logger.warning("ollama.unavailable", error=str(exc), base_url=self.base_url)
            return {
                "available": False,
                "base_url": self.base_url,
                "configured_model": self.model,
                "configured_embed_model": self.embed_model,
                "installed_models": [],
                "error": str(exc),
            }

    @retry(
        retry=retry_if_exception_type((httpx.TimeoutException, httpx.ConnectError)),
        stop=stop_after_attempt(2),
        wait=wait_exponential(multiplier=0.5, min=0.5, max=3),
        reraise=True,
    )
    async def generate_text(
        self,
        prompt: str,
        system_prompt: str | None = None,
        json_mode: bool = False,
        temperature: float = 0.1,
    ) -> str:
        """Generate text from Ollama /api/chat."""
        messages = []
        if system_prompt:
            messages.append({"role": "system", "content": system_prompt})
        messages.append({"role": "user", "content": prompt})

        payload: dict = {
            "model": self.model,
            "messages": messages,
            "stream": False,
            "options": {"temperature": temperature},
        }
        if json_mode:
            payload["format"] = "json"

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(f"{self.base_url}/api/chat", json=payload)
                resp.raise_for_status()
                data = resp.json()
                content = data.get("message", {}).get("content", "")
                if not content:
                    raise AIServiceError("Ollama returned an empty response.")
                return content
        except httpx.HTTPError as exc:
            logger.error("ollama.http_error", model=self.model, error=str(exc))
            raise AIServiceError(f"Ollama request failed: {exc}") from exc

    async def generate_structured(
        self,
        prompt: str,
        response_model: type[T],
        system_prompt: str | None = None,
    ) -> T:
        """Generate JSON from Ollama and validate strictly against a Pydantic model."""
        raw_text = await self.generate_text(
            prompt=prompt,
            system_prompt=system_prompt,
            json_mode=True,
            temperature=0.0,
        )
        cleaned = self._extract_json_block(raw_text)
        try:
            parsed = json.loads(cleaned)
            return response_model.model_validate(parsed)
        except (json.JSONDecodeError, ValidationError) as exc:
            logger.error("ollama.validation_error", model=self.model, error=str(exc))
            raise AIServiceError(f"Invalid structured AI response: {exc}") from exc

    async def create_embedding(self, text: str) -> list[float]:
        """Create a vector embedding using Ollama /api/embeddings."""
        payload = {"model": self.embed_model, "prompt": text}
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                resp = await client.post(f"{self.base_url}/api/embeddings", json=payload)
                resp.raise_for_status()
                embedding = resp.json().get("embedding")
                if not isinstance(embedding, list) or not embedding:
                    raise AIServiceError("Ollama returned an empty embedding.")
                return embedding
        except httpx.HTTPError as exc:
            logger.error("ollama.embedding_error", model=self.embed_model, error=str(exc))
            raise AIServiceError(f"Ollama embedding failed: {exc}") from exc

    @staticmethod
    def _extract_json_block(text: str) -> str:
        stripped = text.strip()
        match = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", stripped, flags=re.DOTALL)
        if match:
            return match.group(1)
        return stripped
