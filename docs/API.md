# API Documentation

Base URL: `/api/v1`

## Health
- `GET /api/v1/health` — Service & runtime status.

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
- `DELETE /api/v1/candidates/me/data` — Delete personal candidate data.
- `GET /api/v1/countries` — List active supported countries/markets.

## Resumes & AI Analysis
- `POST /api/v1/resumes/upload` — Upload PDF or DOCX resume and extract text.
- `GET /api/v1/resumes` — List uploaded resumes.
- `GET /api/v1/resumes/{resume_id}` — Get resume details and extraction.
- `POST /api/v1/resumes/{resume_id}/analyze` — Run structured AI resume analysis.
- `PUT /api/v1/resumes/{resume_id}/profile` — Confirm and sync extracted data to candidate profile.
- `DELETE /api/v1/resumes/{resume_id}` — Delete resume.

## Jobs & Matching
- `GET /api/v1/jobs` — Search and filter active jobs (`query`, `country`, `city`, `workplace_type`, `employment_type`, `skill`, `salary_min`, `visa_sponsorship`, `sort_by`, `page`, `page_size`).
- `GET /api/v1/jobs/{job_id}` — Get job listing detail.
- `GET /api/v1/jobs/recommended` — Hybrid AI-ranked job recommendations for candidate.
- `GET /api/v1/jobs/saved` — List saved jobs.
- `GET /api/v1/jobs/recently-viewed` — List recently viewed jobs.
- `POST /api/v1/jobs/{job_id}/save` / `DELETE /api/v1/jobs/{job_id}/save` — Save or unsave job.
- `POST /api/v1/jobs/{job_id}/view` — Record viewed job.

## Applications, Career-Page Assistance & Email
- `GET /api/v1/applications` — List candidate applications.
- `POST /api/v1/applications` — Create draft application (`email` or `career_page`) awaiting approval.
- `PUT /api/v1/applications/{application_id}` — Update draft email, cover letter, notes, or follow-up date.
- `POST /api/v1/applications/{application_id}/approve` — Approve and submit application.
- `POST /api/v1/applications/{application_id}/reject` — Reject draft application.
- `POST /api/v1/applications/{application_id}/withdraw` — Withdraw submitted application.
- `POST /api/v1/applications/career-page/prepare` — Inspect career-page form fields and prepare safe mapping.
- `GET /api/v1/email-connections` / `POST /api/v1/email-connections/connect` / `DELETE /api/v1/email-connections/{id}` — Manage authorized email connections.

## AI Assistance
- `POST /api/v1/ai/job-match` — Compute detailed match breakdown for a single job.
- `POST /api/v1/ai/cover-letter` — Generate tailored cover letter.
- `POST /api/v1/ai/application-email` — Generate tailored application email.
- `POST /api/v1/ai/interview-preparation` — Generate technical, HR, role, and scenario questions.
- `POST /api/v1/ai/interview-feedback` — Evaluate practice interview answers.

## Notifications
- `GET /api/v1/notifications` — List notifications.
- `POST /api/v1/notifications/{id}/read` / `POST /api/v1/notifications/read-all` — Mark notifications read.
- `GET /api/v1/notifications/preferences` / `PUT /api/v1/notifications/preferences` — Manage alert frequency & thresholds.

## Recruiter Portal
- `GET /api/v1/recruiter/company` / `PUT /api/v1/recruiter/company` — Manage recruiter company profile.
- `GET /api/v1/recruiter/jobs` / `POST /api/v1/recruiter/jobs` — List or publish company job listings.
- `PUT /api/v1/recruiter/jobs/{id}` / `POST /api/v1/recruiter/jobs/{id}/toggle` — Edit or activate/close job listings.
- `GET /api/v1/recruiter/applications` — View candidate applications for company listings.
- `PUT /api/v1/recruiter/applications/{id}/status` — Update candidate application status.

## Administrator Console
- `GET /api/v1/admin/overview` — Platform metrics overview.
- `GET /api/v1/admin/users` / `POST /api/v1/admin/users/{id}/toggle` — User governance.
- `GET /api/v1/admin/job-sources` / `POST /api/v1/admin/job-sources` / `POST /api/v1/admin/job-sources/{id}/toggle` — Job source connector management.
- `GET /api/v1/admin/company-boards` / `POST /api/v1/admin/company-boards` / `POST /api/v1/admin/company-boards/{id}/sync` / `POST /api/v1/admin/company-boards/{id}/toggle` — Company ATS board registration and sync.
- `GET /api/v1/admin/countries` / `POST /api/v1/admin/countries/{code}/toggle` — Market configuration.
- `GET /api/v1/admin/audit-logs` — Security and activity audit trail.
