import json
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.automation.base import CareerPagePreparationResult, detect_anti_bot_or_mfa
from app.collectors.greenhouse import GreenhouseConnector
from app.services.job_service import JobService
from app.services.notification_service import NotificationService


@pytest.mark.asyncio
async def test_captcha_detection_stops_automation() -> None:
    gate = detect_anti_bot_or_mfa('<div class="g-recaptcha" data-sitekey="abc"></div>')
    assert gate is not None
    assert "recaptcha" in gate.lower()

    clean = detect_anti_bot_or_mfa('<form><input name="email" /></form>')
    assert clean is None


@pytest.mark.asyncio
async def test_career_page_prepare_interview_prep_and_notifications(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "phase6@example.com",
            "password": "Password123!",
            "full_name": "Rohan Verma",
            "role": "candidate",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
    user_id = reg.json()["user"]["id"]

    # Ingest a job
    gh = GreenhouseConnector()
    job = gh.normalize_job(
        {
            "id": 888,
            "title": "Backend Platform Engineer",
            "location": {"name": "Singapore"},
            "content": "Python, FastAPI, Redis, Kubernetes",
            "absolute_url": "https://boards.greenhouse.io/cloudco/jobs/888",
        },
        company_name="CloudCo",
    )
    await JobService(db_session).upsert_normalized_job(job)
    await db_session.commit()
    job_id = (await client.get("/api/v1/jobs")).json()["items"][0]["id"]

    # 1. Career-page preparation with mocked adapter
    mock_prep = CareerPagePreparationResult(
        adapter_name="greenhouse_board",
        application_url="https://boards.greenhouse.io/cloudco/jobs/888",
        status="manual_action_required",
        requires_manual_action=True,
        manual_action_reason="Detected verification/anti-bot gate ('recaptcha').",
    )
    with patch(
        "app.automation.adapters.GreenhouseCareerPageAdapter.prepare_application",
        new=AsyncMock(return_value=mock_prep),
    ):
        prep_resp = await client.post(
            "/api/v1/applications/career-page/prepare",
            headers=headers,
            json={"job_id": job_id},
        )
        assert prep_resp.status_code == 200
        assert prep_resp.json()["requires_manual_action"] is True

    # 2. Interview preparation & feedback (mocked Ollama)
    prep_json = json.dumps(
        {
            "technical_questions": [
                {
                    "question": "How do you design idempotent job ingestion pipelines?",
                    "focus_area": "Distributed Systems",
                    "suggested_structure": "Discuss unique constraints, dedup hashes, and retries.",
                }
            ],
            "hr_questions": [],
            "role_specific_questions": [],
            "scenario_questions": [],
        }
    )
    feedback_json = json.dumps(
        {
            "score_out_of_10": 8.5,
            "strengths": ["Clear explanation of idempotency keys"],
            "improvements": ["Mention dead-letter queues for failed tasks"],
            "improved_sample_outline": "Start with unique keys, then retry backoff, then DLQ.",
        }
    )
    with patch(
        "app.ai.ollama_client.OllamaClient.generate_text",
        new=AsyncMock(side_effect=[prep_json, feedback_json]),
    ):
        q_resp = await client.post(
            "/api/v1/ai/interview-preparation",
            headers=headers,
            json={"job_id": job_id},
        )
        assert q_resp.status_code == 200
        assert len(q_resp.json()["technical_questions"]) == 1

        fb_resp = await client.post(
            "/api/v1/ai/interview-feedback",
            headers=headers,
            json={
                "job_id": job_id,
                "question": "How do you design idempotent job ingestion pipelines?",
                "answer": "I use unique source IDs and content hashes with transactional upserts.",
            },
        )
        assert fb_resp.status_code == 200
        assert fb_resp.json()["score_out_of_10"] == 8.5

    # 3. Notifications & preferences
    notif = await NotificationService(db_session).create_notification(
        user_id=user_id,
        category="high_match",
        title="New 92% Match Found",
        message="Backend Platform Engineer at CloudCo matches your profile.",
        link=f"/jobs/{job_id}",
    )
    list_resp = await client.get("/api/v1/notifications", headers=headers)
    assert list_resp.status_code == 200
    assert len(list_resp.json()) == 1
    assert list_resp.json()[0]["is_read"] is False

    read_resp = await client.post(f"/api/v1/notifications/{notif.id}/read", headers=headers)
    assert read_resp.status_code == 200
    assert read_resp.json()["is_read"] is True

    pref_resp = await client.put(
        "/api/v1/notifications/preferences",
        headers=headers,
        json={"frequency": "instant", "min_match_score": 80, "email_enabled": True},
    )
    assert pref_resp.status_code == 200
    assert pref_resp.json()["frequency"] == "instant"
    assert pref_resp.json()["min_match_score"] == 80
