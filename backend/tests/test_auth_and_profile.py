import pytest
from httpx import AsyncClient


@pytest.mark.asyncio
async def test_health_check(client: AsyncClient) -> None:
    response = await client.get("/api/v1/health")
    assert response.status_code == 200
    data = response.json()
    assert data["database"] == "ok"
    assert data["status"] == "ok"


@pytest.mark.asyncio
async def test_supported_countries_seeded(client: AsyncClient) -> None:
    response = await client.get("/api/v1/countries")
    assert response.status_code == 200
    codes = {c["code"] for c in response.json()}
    assert {"IN", "US", "UK", "CA", "DE", "NL", "AU", "SG", "AE", "REMOTE"}.issubset(codes)


@pytest.mark.asyncio
async def test_register_login_refresh_logout_flow(client: AsyncClient) -> None:
    # 1. Register candidate
    reg_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "candidate@example.com",
            "password": "StrongPassword123!",
            "full_name": "Alex Rivera",
            "role": "candidate",
        },
    )
    assert reg_resp.status_code == 201
    reg_data = reg_resp.json()
    assert reg_data["user"]["email"] == "candidate@example.com"
    assert reg_data["user"]["role"] == "candidate"
    assert "access_token" in reg_data
    assert "refresh_token" in reg_data

    # 2. Duplicate registration rejected
    dup_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "candidate@example.com",
            "password": "StrongPassword123!",
            "full_name": "Alex Rivera",
            "role": "candidate",
        },
    )
    assert dup_resp.status_code == 409

    # 3. Admin self-registration forbidden
    admin_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "admin@example.com",
            "password": "StrongPassword123!",
            "full_name": "Admin User",
            "role": "admin",
        },
    )
    assert admin_resp.status_code == 403

    # 4. Login
    login_resp = await client.post(
        "/api/v1/auth/login",
        json={"email": "candidate@example.com", "password": "StrongPassword123!"},
    )
    assert login_resp.status_code == 200
    tokens = login_resp.json()

    # 5. Access protected /auth/me
    me_resp = await client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {tokens['access_token']}"},
    )
    assert me_resp.status_code == 200
    assert me_resp.json()["email"] == "candidate@example.com"

    # 6. Refresh token rotation
    refresh_resp = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert refresh_resp.status_code == 200
    new_tokens = refresh_resp.json()
    assert new_tokens["refresh_token"] != tokens["refresh_token"]

    # Old refresh token should now be rejected
    reused_resp = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": tokens["refresh_token"]},
    )
    assert reused_resp.status_code == 401

    # 7. Logout revokes new refresh token
    logout_resp = await client.post(
        "/api/v1/auth/logout",
        json={"refresh_token": new_tokens["refresh_token"]},
    )
    assert logout_resp.status_code == 200

    after_logout = await client.post(
        "/api/v1/auth/refresh",
        json={"refresh_token": new_tokens["refresh_token"]},
    )
    assert after_logout.status_code == 401


@pytest.mark.asyncio
async def test_password_reset_flow(client: AsyncClient) -> None:
    await client.post(
        "/api/v1/auth/register",
        json={
            "email": "reset@example.com",
            "password": "OldPassword123!",
            "full_name": "Reset User",
            "role": "candidate",
        },
    )

    forgot_resp = await client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "reset@example.com"},
    )
    assert forgot_resp.status_code == 200
    reset_token = forgot_resp.json()["detail"]
    assert reset_token

    reset_resp = await client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewPassword456!"},
    )
    assert reset_resp.status_code == 200

    login_old = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "OldPassword123!"},
    )
    assert login_old.status_code == 401

    login_new = await client.post(
        "/api/v1/auth/login",
        json={"email": "reset@example.com", "password": "NewPassword456!"},
    )
    assert login_new.status_code == 200


@pytest.mark.asyncio
async def test_candidate_profile_and_preferences_rbac(client: AsyncClient) -> None:
    # Register candidate
    cand_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "dev@example.com",
            "password": "Password123!",
            "full_name": "Dev Candidate",
            "role": "candidate",
        },
    )
    cand_token = cand_resp.json()["access_token"]
    cand_headers = {"Authorization": f"Bearer {cand_token}"}

    # Update candidate profile
    update_profile = await client.put(
        "/api/v1/candidates/me",
        headers=cand_headers,
        json={
            "headline": "Senior Python & Next.js Engineer",
            "current_country": "India",
            "current_city": "Bengaluru",
            "total_experience_years": 6.5,
            "technical_skills": ["Python", "FastAPI", "PostgreSQL", "Next.js"],
            "preferred_roles": ["Backend Engineer", "Full-Stack Engineer"],
        },
    )
    assert update_profile.status_code == 200
    profile_data = update_profile.json()
    assert profile_data["headline"] == "Senior Python & Next.js Engineer"
    assert "FastAPI" in profile_data["technical_skills"]

    # Update candidate preferences
    update_prefs = await client.put(
        "/api/v1/candidates/me/preferences",
        headers=cand_headers,
        json={
            "preferred_countries": ["IN", "DE", "REMOTE"],
            "preferred_cities": ["Bengaluru", "Berlin"],
            "workplace_types": ["remote", "hybrid"],
            "expected_salary_min": 80000,
            "expected_salary_max": 120000,
            "salary_currency": "USD",
            "open_to_relocation": True,
            "requires_visa_sponsorship": True,
        },
    )
    assert update_prefs.status_code == 200
    prefs_data = update_prefs.json()
    assert prefs_data["preferred_countries"] == ["IN", "DE", "REMOTE"]
    assert prefs_data["open_to_relocation"] is True

    # Invalid salary range rejected
    bad_salary = await client.put(
        "/api/v1/candidates/me/preferences",
        headers=cand_headers,
        json={"expected_salary_min": 150000, "expected_salary_max": 90000},
    )
    assert bad_salary.status_code == 422

    # Register recruiter and verify RBAC blocks access to candidate endpoint
    rec_resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": "recruiter@example.com",
            "password": "Password123!",
            "full_name": "Recruiter User",
            "role": "recruiter",
        },
    )
    rec_token = rec_resp.json()["access_token"]
    forbidden = await client.get(
        "/api/v1/candidates/me",
        headers={"Authorization": f"Bearer {rec_token}"},
    )
    assert forbidden.status_code == 403
