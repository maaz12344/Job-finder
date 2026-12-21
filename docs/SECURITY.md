# Security & Privacy

- **Password Hashing**: `bcrypt` with per-password salt in the FastAPI backend (`SHA-256` salted tokens in the standalone Node runtime). Password reset tokens are single-use and invalidated on consumption.
- **JWT & Refresh Tokens**: Short-lived access tokens + hashed/stored refresh tokens with single-use rotation and revocation on logout.
- **Role-Based Access Control (RBAC)**: Strictly enforced across both the Next.js API layer and FastAPI (`require_roles(...)`) for `candidate`, `recruiter`, and `admin` roles. Candidates cannot access `/recruiter/*` or `/admin/*` endpoints, and recruiters cannot access `/admin/*` endpoints.
- **HTTP Security Headers**: Configured in `frontend/next.config.ts` (`X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `Referrer-Policy: strict-origin-when-cross-origin`).
- **API Rate Limiting**: Sliding-window per-IP rate limiting (`RATE_LIMIT_PER_MINUTE`, default `300` requests/min) enforced on `/api/v1/*` handlers, returning HTTP `429` when exceeded.
- **Upload Validation**: Resumes are restricted to `.pdf`, `.docx`, and `.txt` extensions, non-empty payloads, and `MAX_UPLOAD_SIZE_MB` (default `10 MB`, returning HTTP `413` on oversized uploads).
- **Duplicate Prevention & Human Approval**: Duplicate applications per candidate/job pair return HTTP `409`. No email or career-page application is submitted until the candidate explicitly approves it.
- **Anti-Bot & Compliance Policy**: Career-page preparation detects CAPTCHA, MFA, and bot gates (`reCAPTCHA`, `hCaptcha`, `Cloudflare`, OTP) and stops automated prefill immediately with `manual_action_required` instead of attempting bypasses.
- **Audit Logging**: Authentication, password resets, resume uploads/deletions, application approvals, recruiter status updates, and administrator governance actions are recorded in audit logs.
- **Personal Data Deletion**: Candidates can permanently delete their profile, preferences, resumes, saved jobs, viewed history, email connections, notifications, and applications via `DELETE /api/v1/candidates/me/data`.
