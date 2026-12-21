# API Documentation (Phase 1)

Base URL: `/api/v1`

## Health
- `GET /api/v1/health` — Database & Ollama connectivity status.

## Authentication
- `POST /api/v1/auth/register` — Register a new user (`candidate` or `recruiter`).
- `POST /api/v1/auth/login` — Authenticate and receive JWT access + refresh tokens.
- `POST /api/v1/auth/refresh` — Rotate refresh token and issue new access token.
- `POST /api/v1/auth/logout` — Revoke refresh token.
- `POST /api/v1/auth/forgot-password` — Request password reset token.
- `POST /api/v1/auth/reset-password` — Reset password using token.
- `GET /api/v1/auth/me` — Get current authenticated user.

## Candidates
- `GET /api/v1/candidates/me` — Get current candidate profile.
- `PUT /api/v1/candidates/me` — Update current candidate profile.
- `GET /api/v1/candidates/me/preferences` — Get candidate search & work preferences.
- `PUT /api/v1/candidates/me/preferences` — Update candidate search & work preferences.
- `GET /api/v1/countries` — List supported countries/markets.
