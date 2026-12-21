# System Architecture

## Overview
The AI-Powered Global Job Discovery and Application Automation Platform is a modular, local-AI-first full-stack application built with Next.js, FastAPI, PostgreSQL (+ pgvector), Redis/Celery, and Ollama.

## Core Layers
1. **Frontend (`frontend/`)**: Next.js (App Router, TypeScript, Tailwind CSS) providing role-based dashboards for Candidates, Recruiters, and Administrators.
2. **Backend API (`backend/app/api/`)**: FastAPI REST API under `/api/v1` with JWT authentication, RBAC, Pydantic validation, and structured logging.
3. **Service & Repository Layer (`backend/app/services/`, `backend/app/repositories/`)**: Clean separation of business logic and database persistence using async SQLAlchemy 2.0.
4. **AI Service Layer (`backend/app/ai/`)**: Centralized Ollama client for LLM inference (`qwen2.5` / `llama`) and embeddings (`nomic-embed-text`) with LangGraph workflow orchestration (Phase 2+).
5. **Job Discovery & Normalization (`backend/app/collectors/`)**: Modular connectors for Greenhouse, Lever, Ashby, and authorized APIs/career pages (Phase 3+).
6. **Automation & Background Workers (`backend/app/tasks/`, `backend/app/automation/`)**: Celery + Redis for scheduled ingestion, matching, notifications, and Playwright for candidate-approved career-page assistance (Phase 5–6).

## Supported Markets (Configurable)
- India (IN)
- United States (US)
- United Kingdom (UK)
- Canada (CA)
- Germany (DE)
- Netherlands (NL)
- Australia (AU)
- Singapore (SG)
- United Arab Emirates (AE)
- Worldwide Remote (REMOTE)
