from abc import ABC, abstractmethod
from pydantic import BaseModel, Field


CAPTCHA_INDICATORS = (
    "recaptcha",
    "hcaptcha",
    "turnstile",
    "verify you are human",
    "captcha",
    "cf-challenge",
)


class CandidateFormContext(BaseModel):
    full_name: str
    email: str
    phone: str | None = None
    linkedin_url: str | None = None
    github_url: str | None = None
    portfolio_url: str | None = None
    resume_path: str | None = None


class PreparedFormField(BaseModel):
    field_name: str
    field_type: str
    mapped_value: str | None = None
    requires_manual_input: bool = False


class CareerPagePreparationResult(BaseModel):
    adapter_name: str
    application_url: str
    status: str  # ready_for_review | manual_action_required
    requires_manual_action: bool = False
    manual_action_reason: str | None = None
    detected_fields: list[PreparedFormField] = Field(default_factory=list)
    resume_attached: bool = False


def detect_anti_bot_or_mfa(page_html: str) -> str | None:
    """Detect CAPTCHA, MFA, or anti-bot gates so automation stops immediately."""
    lower = page_html.lower()
    for indicator in CAPTCHA_INDICATORS:
        if indicator in lower:
            return (
                f"Detected verification/anti-bot gate ('{indicator}'). "
                "Please complete this application directly in your browser."
            )
    if 'type="password"' in lower or "sign in to apply" in lower:
        return "Login or MFA authentication is required by the career site. Please apply manually."
    return None


class CareerPageAdapter(ABC):
    adapter_name: str

    @abstractmethod
    async def prepare_application(
        self, application_url: str, candidate: CandidateFormContext
    ) -> CareerPagePreparationResult:
        """
        Inspect the official application page, map verified candidate fields,
        and return a review state. Never submit without candidate approval,
        and never bypass CAPTCHA, MFA, or site restrictions.
        """
        raise NotImplementedError
