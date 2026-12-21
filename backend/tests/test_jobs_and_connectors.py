from unittest.mock import AsyncMock, patch

import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.collectors.ashby import AshbyConnector
from app.collectors.greenhouse import GreenhouseConnector
from app.collectors.lever import LeverConnector
from app.core.security import hash_password
from app.models.user import User, UserRole
from app.services.job_service import JobService


@pytest.mark.asyncio
async def test_connectors_normalization() -> None:
    gh = GreenhouseConnector()
    gh_job = gh.normalize_job(
        {
            "id": 101,
            "title": "Senior Python Engineer",
            "location": {"name": "Bengaluru, India"},
            "content": "<p>We use Python, FastAPI, PostgreSQL, and Docker.</p>",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/101",
            "first_published": "2026-12-01T10:00:00Z",
        },
        company_name="Acme Corp",
    )
    assert gh_job.source_name == "greenhouse"
    assert gh_job.country == "India"
    assert gh_job.city == "Bengaluru"
    assert "FastAPI" in gh_job.required_skills

    lever = LeverConnector()
    lever_job = lever.normalize_job(
        {
            "id": "lev-202",
            "text": "Staff Backend Engineer (Remote)",
            "categories": {"location": "London, UK", "commitment": "Full-time"},
            "descriptionPlain": "Building TypeScript and Node.js services with Redis.",
            "hostedUrl": "https://jobs.lever.co/acme/lev-202",
            "applyUrl": "https://jobs.lever.co/acme/lev-202/apply",
            "workplaceType": "remote",
            "createdAt": 1765000000000,
        },
        company_name="Acme Corp",
    )
    assert lever_job.source_name == "lever"
    assert lever_job.country == "United Kingdom"
    assert lever_job.workplace_type == "remote"
    assert "Redis" in lever_job.required_skills

    ashby = AshbyConnector()
    ashby_job = ashby.normalize_job(
        {
            "id": "ash-303",
            "title": "AI Platform Engineer",
            "location": "Berlin, Germany",
            "isRemote": False,
            "employmentType": "FullTime",
            "descriptionPlain": "Work with Python, PyTorch, and Kubernetes.",
            "jobUrl": "https://jobs.ashbyhq.com/acme/ash-303",
            "applyUrl": "https://jobs.ashbyhq.com/acme/ash-303/application",
            "publishedAt": "2026-12-10T08:30:00Z",
        },
        company_name="Acme Corp",
    )
    assert ashby_job.source_name == "ashby"
    assert ashby_job.country == "Germany"
    assert ashby_job.city == "Berlin"
    assert "Kubernetes" in ashby_job.required_skills


@pytest.mark.asyncio
async def test_deduplication_preserves_distinct_vacancies(db_session: AsyncSession) -> None:
    service = JobService(db_session)
    gh = GreenhouseConnector()

    job1 = gh.normalize_job(
        {
            "id": 1,
            "title": "Backend Engineer",
            "location": {"name": "Berlin, Germany"},
            "content": "Python and PostgreSQL",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/1",
        },
        company_name="Acme Corp",
    )
    # Same job re-ingested from same source -> updated
    job1_updated = gh.normalize_job(
        {
            "id": 1,
            "title": "Backend Engineer",
            "location": {"name": "Berlin, Germany"},
            "content": "Python, PostgreSQL, and Docker",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/1",
        },
        company_name="Acme Corp",
    )
    # Same title & company & location from another source -> deduplicated
    lever = LeverConnector()
    job1_cross_source_dup = lever.normalize_job(
        {
            "id": "lev-1",
            "text": "Backend Engineer",
            "categories": {"location": "Berlin, Germany"},
            "descriptionPlain": "Python and PostgreSQL",
            "hostedUrl": "https://jobs.lever.co/acme/lev-1",
        },
        company_name="Acme Corp",
    )
    # Legitimate separate vacancy in another city -> created
    job2_london = gh.normalize_job(
        {
            "id": 2,
            "title": "Backend Engineer",
            "location": {"name": "London, UK"},
            "content": "Python and PostgreSQL",
            "absolute_url": "https://boards.greenhouse.io/acme/jobs/2",
        },
        company_name="Acme Corp",
    )

    assert await service.upsert_normalized_job(job1) == "created"
    assert await service.upsert_normalized_job(job1_updated) == "updated"
    assert await service.upsert_normalized_job(job1_cross_source_dup) == "deduplicated"
    assert await service.upsert_normalized_job(job2_london) == "created"
    await db_session.commit()


@pytest.mark.asyncio
async def test_admin_board_sync_search_and_save_jobs(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    # Create an admin user directly in DB for RBAC test
    admin = User(
        email="admin_sync@example.com",
        hashed_password=hash_password("AdminPass123!"),
        full_name="Platform Admin",
        role=UserRole.ADMIN,
        is_active=True,
    )
    db_session.add(admin)
    await db_session.commit()

    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_sync@example.com", "password": "AdminPass123!"},
    )
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # Register candidate
    cand_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "seeker@example.com",
            "password": "Password123!",
            "full_name": "Job Seeker",
            "role": "candidate",
        },
    )
    cand_headers = {"Authorization": f"Bearer {cand_reg.json()['access_token']}"}

    # Candidate cannot register company board (403)
    forbidden = await client.post(
        "/api/v1/admin/company-boards",
        headers=cand_headers,
        json={
            "company_name": "Stripe",
            "ats_provider": "greenhouse",
            "ats_identifier": "stripe",
        },
    )
    assert forbidden.status_code == 403

    # Admin registers company board
    board_resp = await client.post(
        "/api/v1/admin/company-boards",
        headers=admin_headers,
        json={
            "company_name": "ExampleTech",
            "ats_provider": "greenhouse",
            "ats_identifier": "exampletech",
            "country": "United States",
        },
    )
    assert board_resp.status_code == 201
    board_id = board_resp.json()["id"]

    # Sync with mocked GreenhouseConnector.fetch_jobs
    gh = GreenhouseConnector()
    mocked_jobs = [
        gh.normalize_job(
            {
                "id": 9001,
                "title": "Senior FastAPI Engineer (Remote)",
                "location": {"name": "Remote - United States"},
                "content": "Python, FastAPI, PostgreSQL, Redis",
                "absolute_url": "https://boards.greenhouse.io/exampletech/jobs/9001",
            },
            company_name="ExampleTech",
            country_hint="United States",
        )
    ]

    with patch.object(
        GreenhouseConnector, "fetch_jobs", new=AsyncMock(return_value=mocked_jobs)
    ):
        sync_resp = await client.post(
            f"/api/v1/admin/company-boards/{board_id}/sync",
            headers=admin_headers,
        )
        assert sync_resp.status_code == 200
        assert sync_resp.json()["created_count"] == 1

    # Candidate searches jobs
    search_resp = await client.get("/api/v1/jobs?query=FastAPI&workplace_type=remote")
    assert search_resp.status_code == 200
    assert search_resp.json()["total"] == 1
    job_id = search_resp.json()["items"][0]["id"]

    # Candidate saves and unsaves job
    assert (await client.post(f"/api/v1/jobs/{job_id}/save", headers=cand_headers)).status_code == 200
    saved = await client.get("/api/v1/jobs/saved", headers=cand_headers)
    assert len(saved.json()) == 1
    assert (await client.delete(f"/api/v1/jobs/{job_id}/save", headers=cand_headers)).status_code == 200
