import pytest
from httpx import AsyncClient
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.models.country import SupportedCountry
from app.models.job import CompanyJobBoard, JobSource
from app.models.user import User, UserRole


@pytest.mark.asyncio
async def test_recruiter_and_admin_workflows_and_rbac(
    client: AsyncClient, db_session: AsyncSession
) -> None:
    # 1. Register Candidate & Recruiter
    cand_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "cand_p7@example.com",
            "password": "Password123!",
            "full_name": "Asha Nair",
            "role": "candidate",
        },
    )
    assert cand_reg.status_code == 201
    cand_headers = {"Authorization": f"Bearer {cand_reg.json()['access_token']}"}

    rec_reg = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "rec_p7@example.com",
            "password": "Password123!",
            "full_name": "Liam Chen",
            "role": "recruiter",
        },
    )
    assert rec_reg.status_code == 201
    rec_headers = {"Authorization": f"Bearer {rec_reg.json()['access_token']}"}

    # 2. Seed an Admin user directly (registration disallows self-assigning admin)
    admin_user = User(
        email="admin_p7@example.com",
        password_hash=hash_password("Password123!"),
        full_name="Platform Admin",
        role=UserRole.ADMIN,
        is_active=True,
        is_verified=True,
    )
    source = JobSource(
        name="Greenhouse Direct",
        source_type="greenhouse",
        base_url="https://boards-api.greenhouse.io",
        is_enabled=True,
    )
    board = CompanyJobBoard(
        company_name="CloudScale",
        ats_provider="greenhouse",
        ats_identifier="cloudscale",
        integration_status="active",
    )
    db_session.add_all([admin_user, source, board])
    await db_session.commit()

    admin_login = await client.post(
        "/api/v1/auth/login",
        json={"email": "admin_p7@example.com", "password": "Password123!"},
    )
    assert admin_login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

    # 3. RBAC check: candidate cannot access recruiter or admin routes
    assert (await client.get("/api/v1/recruiter/company", headers=cand_headers)).status_code == 403
    assert (await client.get("/api/v1/admin/overview", headers=cand_headers)).status_code == 403
    assert (await client.get("/api/v1/admin/overview", headers=rec_headers)).status_code == 403

    # 4. Recruiter updates company & publishes a job
    comp_resp = await client.put(
        "/api/v1/recruiter/company",
        headers=rec_headers,
        json={
            "name": "Orbital Systems",
            "website": "https://orbital.example.com",
            "career_page_url": "https://boards.greenhouse.io/orbital",
            "country": "Canada",
            "description": "Cloud telemetry platform.",
        },
    )
    assert comp_resp.status_code == 200
    assert comp_resp.json()["name"] == "Orbital Systems"

    job_resp = await client.post(
        "/api/v1/recruiter/jobs",
        headers=rec_headers,
        json={
            "title": "Senior Backend Engineer",
            "description": "Build resilient Python and FastAPI microservices for global markets.",
            "country": "Canada",
            "city": "Toronto",
            "workplace_type": "remote",
            "employment_type": "full_time",
            "required_skills": ["Python", "FastAPI", "PostgreSQL"],
            "visa_sponsorship": True,
        },
    )
    assert job_resp.status_code == 201
    job_id = job_resp.json()["id"]

    # 5. Candidate creates & approves application to that job
    app_create = await client.post(
        "/api/v1/applications",
        headers=cand_headers,
        json={"job_id": job_id, "channel": "email", "generate_with_ai": False},
    )
    assert app_create.status_code == 201
    app_id = app_create.json()["id"]

    # Update email fields & approve
    await client.put(
        f"/api/v1/applications/{app_id}",
        headers=cand_headers,
        json={
            "email_recipient": "jobs@orbital.example.com",
            "email_subject": "Application for Senior Backend Engineer",
            "email_body": "Attached is my application for the Senior Backend Engineer role.",
        },
    )
    approve_resp = await client.post(f"/api/v1/applications/{app_id}/approve", headers=cand_headers)
    assert approve_resp.status_code == 200
    assert approve_resp.json()["status"] == "applied"

    # 6. Recruiter sees submitted application & updates status
    rec_apps = await client.get("/api/v1/recruiter/applications", headers=rec_headers)
    assert rec_apps.status_code == 200
    assert len(rec_apps.json()) == 1
    assert rec_apps.json()[0]["candidate_email"] == "cand_p7@example.com"

    status_resp = await client.put(
        f"/api/v1/recruiter/applications/{app_id}/status",
        headers=rec_headers,
        json={"status": "interview_scheduled"},
    )
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "interview_scheduled"

    # Toggle job closed & back active
    toggle_resp = await client.post(f"/api/v1/recruiter/jobs/{job_id}/toggle", headers=rec_headers)
    assert toggle_resp.status_code == 200
    assert toggle_resp.json()["status"] == "closed"

    # 7. Admin governance checks
    overview = await client.get("/api/v1/admin/overview", headers=admin_headers)
    assert overview.status_code == 200
    assert overview.json()["total_users"] >= 3

    users_resp = await client.get("/api/v1/admin/users", headers=admin_headers)
    assert users_resp.status_code == 200
    cand_id = cand_reg.json()["user"]["id"]
    toggle_user = await client.post(f"/api/v1/admin/users/{cand_id}/toggle", headers=admin_headers)
    assert toggle_user.status_code == 200
    assert toggle_user.json()["is_active"] is False

    src_toggle = await client.post(f"/api/v1/admin/job-sources/{source.id}/toggle", headers=admin_headers)
    assert src_toggle.status_code == 200
    assert src_toggle.json()["is_active"] is False

    brd_toggle = await client.post(f"/api/v1/admin/company-boards/{board.id}/toggle", headers=admin_headers)
    assert brd_toggle.status_code == 200
    assert brd_toggle.json()["integration_status"] == "disabled"

    countries_resp = await client.get("/api/v1/admin/countries", headers=admin_headers)
    assert countries_resp.status_code == 200
    if countries_resp.json():
        code = countries_resp.json()[0]["code"]
        c_toggle = await client.post(f"/api/v1/admin/countries/{code}/toggle", headers=admin_headers)
        assert c_toggle.status_code == 200

    logs_resp = await client.get("/api/v1/admin/audit-logs", headers=admin_headers)
    assert logs_resp.status_code == 200
    assert len(logs_resp.json()) >= 1
