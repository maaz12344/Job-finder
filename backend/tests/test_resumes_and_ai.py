import io
import json
from pathlib import Path
from unittest.mock import AsyncMock, patch

import docx
import fitz
import pytest
from httpx import AsyncClient


def _make_sample_pdf_bytes(text: str) -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _make_sample_docx_bytes(text: str) -> bytes:
    document = docx.Document()
    for line in text.splitlines():
        document.add_paragraph(line)
    buf = io.BytesIO()
    document.save(buf)
    return buf.getvalue()


async def _register_candidate(client: AsyncClient, email: str, name: str = "Jane Doe") -> str:
    resp = await client.post(
        "/api/v1/auth/register",
        json={
            "email": email,
            "password": "StrongPassword123!",
            "full_name": name,
            "role": "candidate",
        },
    )
    assert resp.status_code == 201
    return resp.json()["access_token"]


@pytest.mark.asyncio
async def test_resume_upload_pdf_docx_and_validation(
    client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services import resume_service

    monkeypatch.setattr(resume_service.settings, "STORAGE_PATH", str(tmp_path))
    token = await _register_candidate(client, "resume1@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    # 1. Valid PDF upload
    pdf_bytes = _make_sample_pdf_bytes(
        "Jane Doe\nSenior Python Engineer\nSkills: Python, FastAPI, PostgreSQL, Docker\n"
        "Experience: 5 years building distributed backend APIs at Acme Corp."
    )
    pdf_resp = await client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("jane_resume.pdf", pdf_bytes, "application/pdf")},
    )
    assert pdf_resp.status_code == 201
    pdf_data = pdf_resp.json()
    assert pdf_data["original_filename"] == "jane_resume.pdf"
    assert pdf_data["extraction_method"] == "pymupdf"
    assert "FastAPI" in pdf_data["extracted_text"]
    assert pdf_data["is_primary"] is True

    # 2. Valid DOCX upload
    docx_bytes = _make_sample_docx_bytes(
        "Jane Doe\nFull-Stack Developer\nSkills: TypeScript, Next.js, React, Python"
    )
    docx_resp = await client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={
            "file": (
                "jane_resume.docx",
                docx_bytes,
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            )
        },
    )
    assert docx_resp.status_code == 201
    assert docx_resp.json()["extraction_method"] == "python_docx"
    assert "Next.js" in docx_resp.json()["extracted_text"]

    # 3. Invalid extension rejected
    bad_ext = await client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("notes.txt", b"hello world", "text/plain")},
    )
    assert bad_ext.status_code == 400

    # 4. Spoofed PDF header rejected
    fake_pdf = await client.post(
        "/api/v1/resumes/upload",
        headers=headers,
        files={"file": ("fake.pdf", b"NOT_A_PDF_HEADER", "application/pdf")},
    )
    assert fake_pdf.status_code == 400


@pytest.mark.asyncio
async def test_resume_ai_analysis_confirmation_and_privacy(
    client: AsyncClient, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    from app.services import resume_service

    monkeypatch.setattr(resume_service.settings, "STORAGE_PATH", str(tmp_path))

    token_a = await _register_candidate(client, "cand_a@example.com", "Candidate A")
    token_b = await _register_candidate(client, "cand_b@example.com", "Candidate B")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    pdf_bytes = _make_sample_pdf_bytes(
        "Candidate A\nEmail: cand_a@example.com\n"
        "Summary: Backend engineer with 6 years of Python and PostgreSQL experience.\n"
        "Skills: Python, FastAPI, PostgreSQL, Redis, Docker\n"
        "Experience: Senior Software Engineer at CloudTech (2020-2026)."
    )
    up_resp = await client.post(
        "/api/v1/resumes/upload",
        headers=headers_a,
        files={"file": ("cand_a.pdf", pdf_bytes, "application/pdf")},
    )
    assert up_resp.status_code == 201
    resume_id = up_resp.json()["id"]

    # Privacy: Candidate B cannot read, analyze, or delete Candidate A's resume
    assert (await client.get(f"/api/v1/resumes/{resume_id}", headers=headers_b)).status_code == 404
    assert (
        await client.post(f"/api/v1/resumes/{resume_id}/analyze", headers=headers_b)
    ).status_code == 404
    assert (await client.delete(f"/api/v1/resumes/{resume_id}", headers=headers_b)).status_code == 404

    # Mock OllamaClient.generate_text for structured extraction + candidate profiling
    structured_json = json.dumps(
        {
            "full_name": "Candidate A",
            "email": "cand_a@example.com",
            "phone_number": None,
            "professional_summary": "Backend engineer with 6 years of Python and PostgreSQL experience.",
            "technical_skills": ["Python", "FastAPI", "PostgreSQL", "Redis", "Docker"],
            "soft_skills": ["Communication"],
            "total_experience_years": 6.0,
            "previous_employers": ["CloudTech"],
            "job_titles": ["Senior Software Engineer"],
            "experience": [
                {
                    "company": "CloudTech",
                    "title": "Senior Software Engineer",
                    "start_date": "2020",
                    "end_date": "2026",
                    "is_current": True,
                }
            ],
            "education": [],
            "certifications": [],
            "projects": [],
            "achievements": [],
            "preferred_job_roles": ["Senior Backend Engineer"],
        }
    )
    ai_profile_json = json.dumps(
        {
            "primary_skills": ["Python", "FastAPI", "PostgreSQL"],
            "secondary_skills": ["Redis", "Docker"],
            "experience_level": "senior",
            "suitable_job_titles": ["Senior Backend Engineer", "Python Platform Engineer"],
            "industry_preferences": ["Cloud Software"],
            "location_preferences": [],
            "missing_skills": ["Kubernetes"],
            "potential_career_paths": ["Staff Backend Engineer", "Engineering Manager"],
        }
    )

    with patch(
        "app.ai.ollama_client.OllamaClient.generate_text",
        new=AsyncMock(side_effect=[structured_json, ai_profile_json]),
    ):
        analyze_resp = await client.post(f"/api/v1/resumes/{resume_id}/analyze", headers=headers_a)
        assert analyze_resp.status_code == 200
        ext_data = analyze_resp.json()
        assert ext_data["status"] == "completed"
        assert ext_data["structured_data"]["full_name"] == "Candidate A"
        assert ext_data["ai_profile"]["experience_level"] == "senior"
        assert ext_data["is_confirmed_by_candidate"] is False

    # Candidate edits & confirms profile
    confirm_resp = await client.put(
        f"/api/v1/resumes/{resume_id}/profile",
        headers=headers_a,
        json={
            "headline": "Senior Python & FastAPI Engineer",
            "summary": "Backend engineer with 6+ years of Python and PostgreSQL experience.",
            "total_experience_years": 6.5,
            "technical_skills": ["Python", "FastAPI", "PostgreSQL", "Kubernetes"],
            "soft_skills": ["Mentoring"],
            "preferred_roles": ["Senior Backend Engineer"],
            "education": [],
            "experience": [],
            "certifications": [],
            "projects": [],
        },
    )
    assert confirm_resp.status_code == 200
    assert confirm_resp.json()["is_confirmed_by_candidate"] is True

    # Verify CandidateProfile was updated
    profile_resp = await client.get("/api/v1/candidates/me", headers=headers_a)
    assert profile_resp.status_code == 200
    assert profile_resp.json()["headline"] == "Senior Python & FastAPI Engineer"
    assert "Kubernetes" in profile_resp.json()["technical_skills"]

    # Delete resume
    del_resp = await client.delete(f"/api/v1/resumes/{resume_id}", headers=headers_a)
    assert del_resp.status_code == 200
    assert (await client.get(f"/api/v1/resumes/{resume_id}", headers=headers_a)).status_code == 404
