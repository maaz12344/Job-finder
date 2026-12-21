import json
from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.collectors.greenhouse import GreenhouseConnector
from app.models.application import EmailConnection
from app.services.job_service import JobService


@pytest.mark.asyncio
async def test_email_connection_encryption_and_application_approval_flow(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    # 1. Register two candidates
    reg_a = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "applicant_a@example.com",
            "password": "Password123!",
            "full_name": "Priya Sharma",
            "role": "candidate",
        },
    )
    headers_a = {"Authorization": f"Bearer {reg_a.json()['access_token']}"}

    reg_b = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "applicant_b@example.com",
            "password": "Password123!",
            "full_name": "Other User",
            "role": "candidate",
        },
    )
    headers_b = {"Authorization": f"Bearer {reg_b.json()['access_token']}"}

    await client.put(
        "/api/v1/candidates/me",
        headers=headers_a,
        json={
            "summary": "Backend engineer with 5 years of Python and FastAPI experience.",
            "technical_skills": ["Python", "FastAPI", "PostgreSQL"],
            "total_experience_years": 5.0,
        },
    )

    # 2. Connect OAuth email and verify token is encrypted at rest
    raw_oauth_token = "ya29.super-secret-oauth-token-12345"
    conn_resp = await client.post(
        "/api/v1/email-connections/connect",
        headers=headers_a,
        json={
            "provider": "gmail",
            "email_address": "priya@gmail.com",
            "access_token": raw_oauth_token,
        },
    )
    assert conn_resp.status_code == 201
    conn_id = conn_resp.json()["id"]

    db_conn = (
        await db_session.execute(select(EmailConnection).where(EmailConnection.id == conn_id))
    ).scalar_one()
    assert db_conn.encrypted_access_token != raw_oauth_token

    # 3. Ingest a job
    gh = GreenhouseConnector()
    job = gh.normalize_job(
        {
            "id": 777,
            "title": "Senior FastAPI Developer",
            "location": {"name": "Bengaluru, India"},
            "content": "Python, FastAPI, PostgreSQL",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/777",
        },
        company_name="Acme India",
    )
    await JobService(db_session).upsert_normalized_job(job)
    await db_session.commit()

    jobs_resp = await client.get("/api/v1/jobs")
    job_id = jobs_resp.json()["items"][0]["id"]

    # 4. Create application with AI-generated cover letter & email (mocked Ollama)
    mock_cover = "Dear Hiring Team, I bring 5 years of Python and FastAPI experience..."
    mock_email = json.dumps(
        {
            "subject": "Application: Senior FastAPI Developer - Priya Sharma",
            "body": "Hello, please find my application attached.",
        }
    )
    with patch(
        "app.ai.ollama_client.OllamaClient.generate_text",
        new=AsyncMock(side_effect=[mock_cover, mock_email]),
    ):
        app_resp = await client.post(
            "/api/v1/applications",
            headers=headers_a,
            json={
                "job_id": job_id,
                "channel": "email",
                "email_recipient": "jobs@acme.example.com",
                "generate_with_ai": True,
            },
        )
        assert app_resp.status_code == 201
        app_data = app_resp.json()
        assert app_data["status"] == "awaiting_approval"
        assert "FastAPI" in app_data["cover_letter_text"]
        app_id = app_data["id"]

    # 5. Duplicate application for same job rejected (409)
    dup_resp = await client.post(
        "/api/v1/applications",
        headers=headers_a,
        json={"job_id": job_id, "channel": "email"},
    )
    assert dup_resp.status_code == 409

    # 6. Cross-candidate privacy check
    assert (await client.get(f"/api/v1/applications/{app_id}", headers=headers_b)).status_code == 404

    # 7. Approve & submit using mock email provider (never sends real email)
    approve_resp = await client.post(
        f"/api/v1/applications/{app_id}/approve",
        headers=headers_a,
        json={"provider": "mock"},
    )
    assert approve_resp.status_code == 200
    approved = approve_resp.json()
    assert approved["status"] == "applied"
    assert approved["submission_confirmation"].startswith("mock:")
    assert len(approved["events"]) >= 2

    # 8. Withdraw application
    withdraw_resp = await client.post(f"/api/v1/applications/{app_id}/withdraw", headers=headers_a)
    assert withdraw_resp.status_code == 200
    assert withdraw_resp.json()["status"] == "withdrawn"

    # 9. Disconnect email
    del_conn = await client.delete(f"/api/v1/email-connections/{conn_id}", headers=headers_a)
    assert del_conn.status_code == 200
