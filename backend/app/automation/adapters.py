from pathlib import Path
from app.automation.base import (
    CandidateFormContext,
    CareerPageAdapter,
    CareerPagePreparationResult,
    PreparedFormField,
    detect_anti_bot_or_mfa,
)


class PlaywrightCareerPageAdapter(CareerPageAdapter):
    """Modular Playwright-based adapter for permitted career pages."""

    adapter_name = "playwright_generic"

    async def prepare_application(
        self, application_url: str, candidate: CandidateFormContext
    ) -> CareerPagePreparationResult:
        try:
            from playwright.async_api import async_playwright
        except ImportError:
            return CareerPagePreparationResult(
                adapter_name=self.adapter_name,
                application_url=application_url,
                status="manual_action_required",
                requires_manual_action=True,
                manual_action_reason=(
                    "Playwright browser runtime is not installed in this environment. "
                    "Open the official application URL directly to complete submission."
                ),
            )

        try:
            async with async_playwright() as p:
                browser = await p.chromium.launch(headless=True)
                page = await browser.new_page()
                await page.goto(application_url, wait_until="domcontentloaded", timeout=20000)
                html_content = await page.content()

                gate_reason = detect_anti_bot_or_mfa(html_content)
                if gate_reason:
                    await browser.close()
                    return CareerPagePreparationResult(
                        adapter_name=self.adapter_name,
                        application_url=application_url,
                        status="manual_action_required",
                        requires_manual_action=True,
                        manual_action_reason=gate_reason,
                    )

                detected = await self._inspect_and_map_fields(page, candidate)
                resume_attached = bool(
                    candidate.resume_path and Path(candidate.resume_path).exists()
                )
                await browser.close()
                return CareerPagePreparationResult(
                    adapter_name=self.adapter_name,
                    application_url=application_url,
                    status="ready_for_review",
                    requires_manual_action=False,
                    detected_fields=detected,
                    resume_attached=resume_attached,
                )
        except Exception as exc:
            return CareerPagePreparationResult(
                adapter_name=self.adapter_name,
                application_url=application_url,
                status="manual_action_required",
                requires_manual_action=True,
                manual_action_reason=(
                    f"Could not automate career page ({exc}). "
                    "Please open the official URL to apply manually."
                ),
            )

    async def _inspect_and_map_fields(
        self, page, candidate: CandidateFormContext
    ) -> list[PreparedFormField]:
        fields: list[PreparedFormField] = []
        inputs = await page.query_selector_all("input, textarea")
        for el in inputs[:25]:
            name = (await el.get_attribute("name")) or (await el.get_attribute("id")) or ""
            input_type = (await el.get_attribute("type")) or "text"
            low = name.lower()
            if input_type in {"hidden", "submit", "button"}:
                continue

            mapped: str | None = None
            manual = False
            if "email" in low:
                mapped = candidate.email
            elif "phone" in low or "tel" in low:
                mapped = candidate.phone
            elif "first" in low and "name" in low:
                mapped = candidate.full_name.split()[0]
            elif "last" in low and "name" in low:
                parts = candidate.full_name.split()
                mapped = parts[-1] if len(parts) > 1 else ""
            elif "name" in low:
                mapped = candidate.full_name
            elif "linkedin" in low:
                mapped = candidate.linkedin_url
            elif "github" in low:
                mapped = candidate.github_url
            elif input_type == "file":
                mapped = candidate.resume_path
            else:
                # Never fabricate answers to custom eligibility/attestation questions
                manual = True

            fields.append(
                PreparedFormField(
                    field_name=name or input_type,
                    field_type=input_type,
                    mapped_value=mapped,
                    requires_manual_input=manual,
                )
            )
        return fields


class GreenhouseCareerPageAdapter(PlaywrightCareerPageAdapter):
    adapter_name = "greenhouse_board"


def get_career_page_adapter(application_url: str) -> CareerPageAdapter:
    if "greenhouse.io" in application_url.lower():
        return GreenhouseCareerPageAdapter()
    return PlaywrightCareerPageAdapter()
