# Database Documentation

## Phase 1 Tables
- `users`: Core authentication accounts (`id`, `email`, `hashed_password`, `full_name`, `role`, `is_active`, `is_verified`, `deleted_at`, `created_at`, `updated_at`).
- `refresh_tokens`: Hashed refresh tokens with expiration, revocation status, and device/user-agent metadata.
- `password_reset_tokens`: Hashed one-time password reset tokens with expiry.
- `candidate_profiles`: Candidate professional profile, location, salary expectations, work authorization, relocation, and workplace preferences.
- `recruiter_profiles`: Recruiter profile linked to `users` and (in future phases) `companies`.
- `supported_countries`: Configurable list of supported job markets (code, name, default currency, active flag).
- `audit_logs`: Security and activity audit trail (`user_id`, `action`, `resource_type`, `resource_id`, `details`, `ip_address`, `created_at`).

## Migrations
Managed with Alembic (`backend/migrations/`).
Run migrations:
```bash
cd backend
alembic upgrade head
```
