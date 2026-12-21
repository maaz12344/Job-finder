from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.collectors.greenhouse import GreenhouseConnector
from app.services.job_service import JobService


@pytest.mark.asyncio
async def test_hybrid_job_matching_and_recommendations(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    # 1. Register candidate and configure profile + preferences
    reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "matcher@example.com",
            "password": "Password123!",
            "full_name": "Samira Patel",
            "role": "candidate",
        },
    )
    headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}

    await client.put(
        "/api/v1/candidates/me",
        headers=headers,
        json={
            "headline": "Senior Python & FastAPI Engineer",
            "total_experience_years": 6.0,
            "technical_skills": ["Python", "FastAPI", "PostgreSQL", "Docker"],
            "preferred_roles": ["Senior Backend Engineer", "Python Engineer"],
        },
    )
    await client.put(
        "/api/v1/candidates/me/preferences",
        headers=headers,
        json={
            "preferred_countries": ["IN", "REMOTE"],
            "workplace_types": ["remote", "hybrid"],
            "employment_types": ["full_time"],
            "expected_salary_min": 70000,
        },
    )

    # 2. Ingest two distinct jobs: one strong match, one weak match
    job_service = JobService(db_session)
    gh = GreenhouseConnector()
    strong_job = gh.normalize_job(
        {
            "id": 501,
            "title": "Senior Python Backend Engineer (Remote)",
            "location": {"name": "Bengaluru, India"},
            "content": "Looking for Python, FastAPI, PostgreSQL, Docker, and Kubernetes.",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/501",
        },
        company_name="Acme India",
        country_hint="India",
    )
    weak_job = gh.normalize_job(
        {
            "id": 502,
            "title": "iOS Mobile Designer",
            "location": {"name": "New York, United States"},
            "content": "Requires Swift, Figma, and Xcode.",
            "absolute_url": "https://boards.greenhouse.io/designco/jobs/502",
        },
        company_name="DesignCo",
        country_hint="United States",
    )
    await job_service.upsert_normalized_job(strong_job)
    await job_service.upsert_normalized_job(weak_job)
    await db_session.commit()

    # 3. Call /jobs/recommended with mocked Ollama embeddings
    fake_vec = [0.5, 0.5, 0.5, 0.5]
    with patch(
        "app.ai.ollama_client.OllamaClient.create_embedding",
        new=AsyncMock(return_value=fake_vec),
    ):
        rec_resp = await client.get("/api/v1/jobs/recommended", headers=headers)
        assert rec_resp.status_code == 200
        items = rec_resp.json()
        assert len(items) == 2

        top = items[0]
        bottom = items[1]
        assert top["job"]["source_job_id"] == "501"
        assert top["overall_score"] > bottom["overall_score"]
        assert "Python" in top["matching_skills"]
        assert "Kubernetes" in top["missing_skills"]
        assert top["semantic_similarity"] == 1.0
        assert "not hiring probability" in top["disclaimer"].lower()

        # 4. On-demand /ai/job-match with custom weights
        match_resp = await client.post(
            "/api/v1/ai/job-match",
            headers=headers,
            json={
                "job_id": top["job_id"],
                "use_embeddings": False,
                "weights": {
                    "skills": 0.5,
                    "experience": 0.2,
                    "role": 0.1,
                    "education": 0.05,
                    "location": 0.1,
                    "other": 0.05,
                },
            },
        )
        assert match_resp.status_code == 200
        assert match_resp.json()["weights_used"]["skills"] == 0.5
