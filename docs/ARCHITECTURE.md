# System Architecture

## Overview
The AI-Powered Global Job Discovery and Application Automation Platform ("GlobalHire AI") is a modular, local-AI-first full-stack application covering Phases 1–8 across Candidate, Recruiter, and Administrator roles.

## Runtime Modes
1. **Standalone Web Runtime (`frontend/`)**:
   - Next.js 15 (App Router, TypeScript, Tailwind CSS) running on port `3000` with `output: "standalone"` and security headers enabled.
   - Built-in `/api/v1/[...path]` API gateway backed by `/tmp/globalhire-store-v2.json` snapshot persistence, enabling zero-dependency local execution without requiring external API keys or databases.
2. **Full Python + PostgreSQL Runtime (`backend/`)**:
   - FastAPI REST API under `/api/v1` with async SQLAlchemy 2.0, PostgreSQL + `pgvector`, Alembic migrations, Celery + Redis background workers, Playwright career-page adapters, and Ollama (`qwen2.5` / `llama` + `nomic-embed-text`).

## Core Modules (Phases 1–8)
1. **Authentication & RBAC (`auth`)**: Registration, login, logout, token refresh rotation, forgot/reset password, and role checks (`candidate`, `recruiter`, `admin`).
2. **Candidate Profile & Resumes (`candidates`, `resumes`)**: Resume upload with validation, text extraction + OCR fallback, structured AI extraction, candidate confirmation, and full personal data deletion.
3. **Job Discovery & Normalization (`jobs`, `collectors`)**: Connectors for Greenhouse, Lever, Ashby, and direct recruiter listings with deduplication and multi-filter search.
4. **Hybrid Matching Engine (`matching`)**: Configurable weighted scoring across skills (35%), experience (20%), role similarity (15%), education (5%), location (10%), and other requirements (15%) including work authorization checks.
5. **Application Automation & Tracking (`applications`, `email_connections`, `automation`)**: AI cover letter & application email drafts, Phase 6 career-page form preparation with anti-bot manual fallback, explicit candidate approval gate, and full timeline tracking.
6. **Interview Preparation & Notifications (`ai`, `notifications`)**: Role-tailored technical/HR/scenario question generation, structured answer evaluation, and configurable in-app alerts.
7. **Recruiter Portal & Admin Governance (`recruiter`, `admin_governance`)**: Recruiter company management, job publishing/toggling, applicant status updates, and Admin oversight over users, ATS company boards, job sources, supported countries, and audit logs.
8. **Quality & Testing (`frontend/tests/`, `backend/tests/`)**: Node 22 integration/E2E API tests (`npm test`) and Python FastAPI Pytest suites.

## Supported Markets (Configurable)
- India (`IN`)
- United States (`US`)
- United Kingdom (`UK`)
- Canada (`CA`)
- Germany (`DE`)
- Netherlands (`NL`)
- Australia (`AU`)
- Singapore (`SG`)
- UAE (`AE`)
- Worldwide Remote (`REMOTE`)
