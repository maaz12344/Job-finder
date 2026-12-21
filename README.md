AI Job Automation Platform

An AI-powered global job discovery, intelligent job matching, and application assistance platform built using Ollama, Python, FastAPI, Next.js, PostgreSQL, and open-source technologies.

1. Project Description

The AI Job Automation Platform helps candidates discover relevant job opportunities based on their resumes, skills, experience, education, and career preferences.

The system collects jobs from supported job sources, normalizes job information, identifies relevant opportunities, and assists candidates with customized applications.

The platform supports multiple countries and international job searches.

Main Objectives
Automate job discovery.
Analyze uploaded resumes.
Extract candidate skills and experience.
Find relevant jobs using semantic matching.
Calculate job relevance scores.
Generate customized cover letters.
Generate job application emails.
Assist with permitted career-page applications.
Track application progress.
Provide AI-powered interview preparation.
2. Supported Job Markets

Initial target markets:

India
United States
United Kingdom
Canada
Germany
Netherlands
Australia
Singapore
UAE
Worldwide remote opportunities

Country support must be configurable.

Each job must include country, location, currency, workplace type, and relevant work authorization information when available.

Do not assume international eligibility based only on remote status.

3. Technology Stack
Frontend
Next.js
React
TypeScript
Tailwind CSS
shadcn/ui
Backend
Python
FastAPI
SQLAlchemy
Pydantic
Alembic
AI
Ollama
Qwen or Llama
Nomic Embed Text
LangGraph
Database
PostgreSQL
pgvector
Resume Processing
PyMuPDF
Docling
Tesseract OCR
Automation
Playwright
Celery
Redis
Testing
Pytest
Playwright
API integration tests
4. High-Level Architecture
text
                  CANDIDATE
                      |
                      v
               NEXT.JS FRONTEND
                      |
                      v
                FASTAPI BACKEND
                      |
          +-----------+-----------+
          |           |           |
          v           v           v
      AI SERVICE   JOB ENGINE   USER SERVICE
          |           |           |
          v           v           v
       OLLAMA     JOB SOURCES   AUTHENTICATION
          |           |
          |      +----+------+
          |      |    |      |
          |      v    v      v
          |  GREENHOUSE LEVER ASHBY
          |      |
          |      v
          |  NORMALIZATION
          |      |
          |      v
          |  DEDUPLICATION
          |      |
          +------+
             |
             v
        POSTGRESQL
          + PGVECTOR
             |
             v
       MATCHING ENGINE
             |
             v
     APPLICATION WORKFLOW
        /           \
       v             v
    EMAIL       CAREER PAGES
       |             |
       +------+------+
              |
              v
       APPLICATION TRACKING

5. Main Application Modules
5.1 Authentication
User registration.
Login.
Logout.
JWT authentication.
Refresh tokens.
Role-based permissions.
Password reset.
5.2 Candidate Profile

Store:

Personal information.
Skills.
Education.
Experience.
Certifications.
Projects.
Preferred countries.
Preferred locations.
Expected salary.
Employment preferences.
Remote preferences.
Work authorization.
Relocation preferences.
5.3 Resume Management

Supported formats:

PDF.
DOCX.

Processing pipeline:

Upload resume.
Validate file.
Extract text.
Apply OCR when needed.
Send extracted content to Ollama.
Receive structured JSON.
Validate JSON.
Save candidate profile.
Allow candidate review and correction.
5.4 Job Discovery

Initial connectors:

Greenhouse.
Lever.
Ashby.
Authorized external job APIs.
Permitted company career pages.
Authorized email job alerts.

Official references:

Greenhouse: https://docs.greenhouse.io/job-board
Lever: https://github.com/lever/postings-api
Ashby: https://developers.ashbyhq.com/docs/public-job-posting-api

Each source must implement a common connector interface.

Conceptual interface:

python
class JobSourceConnector:
    async def fetch_jobs(self, company_identifier):
        raise NotImplementedError

    def normalize_job(self, raw_job):
        raise NotImplementedError


Each integration must implement appropriate error handling, request timeouts, retry limits, and source-specific usage restrictions.

5.5 Job Normalization

All job listings must follow a standardized schema.

Required fields:

Company.
Job title.
Description.
Country.
City.
Salary.
Currency.
Skills.
Experience.
Employment type.
Workplace type.
Source.
Source job ID.
Job URL.
Application URL.
Publication date.
Status.
5.6 Job Matching

Use a hybrid matching architecture.

Components:

Keyword matching.
Skill matching.
Experience matching.
Embedding similarity.
Location compatibility.
Salary compatibility.
Work authorization compatibility.

Initial scoring weights:

Factor	Weight
Skills	35%
Experience	20%
Job role similarity	15%
Education	5%
Location	10%
Other requirements	15%

Weights must be configurable.

Matching scores are relevance indicators, not hiring probabilities.

5.7 Application Automation

Supported workflows:

Email:

Generate customized email.
Select approved resume.
Preview content.
Obtain candidate approval.
Submit using authorized email integration.
Record application.

Career pages:

Open supported official application URL.
Identify supported form fields.
Fill verified candidate details.
Upload approved resume.
Prepare application for review.
Obtain candidate approval before submission.
Record confirmation.

Manual intervention must be supported.

Do not bypass CAPTCHA, MFA, website restrictions, or prohibited automation.

5.8 Application Tracking

Statuses:

Discovered.
Recommended.
Saved.
Draft.
Awaiting approval.
Applied.
Submission failed.
Under review.
Interview.
Rejected.
Offer received.
Withdrawn.
5.9 AI Career Assistance

Features:

Resume analysis.
Cover letter generation.
Skill gap analysis.
Interview question generation.
Interview answer feedback.
Career recommendations.
6. Database Schema

Initial database tables:

Table	Responsibility
users	Authentication and roles
candidate_profiles	Candidate information
recruiter_profiles	Recruiter information
companies	Company details
resumes	Uploaded resumes
resume_extractions	AI-extracted information
skills	Skill master records
candidate_skills	Candidate skills
candidate_preferences	Search preferences
job_sources	External source configuration
company_job_boards	ATS company registry
jobs	Normalized job listings
job_skills	Job skill relationships
job_embeddings	Vector representations
job_matches	Candidate-job matching results
saved_jobs	Saved opportunities
applications	Application records
application_documents	Application documents
application_events	Application history
email_connections	Authorized email integration
notifications	User notifications
automation_tasks	Background task status
audit_logs	Security and activity events

Use PostgreSQL foreign keys, indexes, unique constraints, and appropriate transaction management.

Use pgvector for semantic similarity search.

Use Alembic for schema migrations.

7. API Structure

Base URL:

text
/api/v1

Authentication
text
POST /auth/register
POST /auth/login
POST /auth/logout
POST /auth/refresh
POST /auth/forgot-password

Candidate
text
GET    /candidates/me
PUT    /candidates/me
GET    /candidates/me/preferences
PUT    /candidates/me/preferences

Resume
text
POST   /resumes/upload
GET    /resumes
GET    /resumes/{resume_id}
POST   /resumes/{resume_id}/analyze
PUT    /resumes/{resume_id}/profile
DELETE /resumes/{resume_id}

Jobs
text
GET    /jobs
GET    /jobs/{job_id}
POST   /jobs/search
GET    /jobs/recommended
POST   /jobs/{job_id}/save
DELETE /jobs/{job_id}/save

Job Collection
text
POST /admin/job-sources
GET  /admin/job-sources
POST /admin/job-sources/{source_id}/sync
GET  /admin/job-sources/{source_id}/status

Applications
text
GET  /applications
GET  /applications/{application_id}
POST /applications/{application_id}/approve
POST /applications/{application_id}/reject
POST /applications/{application_id}/withdraw

AI
text
POST /ai/resume-analysis
POST /ai/job-match
POST /ai/cover-letter
POST /ai/application-email
POST /ai/interview-preparation


All endpoints must implement appropriate authorization and validation.

8. Ollama Configuration

Install Ollama from:

https://ollama.com/

Example local setup:

bash
ollama pull qwen2.5
ollama pull nomic-embed-text

ollama serve


Verify installation:

bash
ollama list


Configure the backend:

env
OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5
OLLAMA_EMBED_MODEL=nomic-embed-text


Model selection must remain configurable.

The application should check model availability at startup or through a health endpoint.

9. Environment Variables

Create .env.example.

Example:

env
APP_ENV=development
APP_NAME=AI Job Automation
SECRET_KEY=replace_me
DATABASE_URL=postgresql+asyncpg://postgres:password@localhost:5432/jobfinder

OLLAMA_BASE_URL=http://localhost:11434
OLLAMA_MODEL=qwen2.5
OLLAMA_EMBED_MODEL=nomic-embed-text

REDIS_URL=redis://localhost:6379/0

FRONTEND_URL=http://localhost:3000
BACKEND_URL=http://localhost:8000

GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=

MICROSOFT_CLIENT_ID=
MICROSOFT_CLIENT_SECRET=

STORAGE_PATH=./storage
MAX_UPLOAD_SIZE_MB=10

LOG_LEVEL=INFO


Never commit real secrets or credentials.

10. Suggested Project Structure
text
ai-job-automation/
|
|-- frontend/
|   |-- src/
|   |   |-- app/
|   |   |-- components/
|   |   |-- hooks/
|   |   |-- services/
|   |   |-- types/
|   |   |-- lib/
|   |-- public/
|   |-- package.json
|   |-- Dockerfile
|
|-- backend/
|   |-- app/
|   |   |-- api/
|   |   |-- core/
|   |   |-- models/
|   |   |-- schemas/
|   |   |-- services/
|   |   |-- repositories/
|   |   |-- collectors/
|   |   |-- ai/
|   |   |-- automation/
|   |   |-- tasks/
|   |   |-- utils/
|   |   |-- main.py
|   |
|   |-- migrations/
|   |-- tests/
|   |-- requirements.txt
|   |-- Dockerfile
|
|-- docs/
|   |-- ARCHITECTURE.md
|   |-- DATABASE.md
|   |-- API.md
|   |-- JOB_SOURCES.md
|   |-- SECURITY.md
|
|-- storage/
|-- scripts/
|-- .env.example
|-- .gitignore
|-- docker-compose.yml
|-- README.md

11. Background Processing

Use Celery and Redis.

Scheduled tasks:

Job discovery.
Job synchronization.
Expired job verification.
Embedding generation.
Candidate matching.
Notification delivery.
Follow-up reminders.

Each task should have:

Unique task ID.
Status.
Start timestamp.
Completion timestamp.
Error information.
Retry count.
12. Security Requirements
Hash passwords.
Encrypt sensitive tokens.
Validate uploaded files.
Enforce file-size restrictions.
Protect private candidate information.
Use role-based access control.
Apply API rate limiting.
Prevent duplicate applications.
Keep audit records.
Implement user data deletion.
Require explicit consent for email access.
Never send applications without required authorization.
13. Testing Requirements

Create tests for:

Registration and authentication.
Resume upload.
Resume parsing.
AI response validation.
Job connectors.
Job normalization.
Duplicate detection.
Semantic matching.
Application generation.
Application approval.
Email integration.
Application tracking.
User access restrictions.

Use mocked job sources and test email providers.

Never submit real job applications during automated tests.

14. Development Roadmap

Phase 1: Foundation

Create frontend and backend.
Configure PostgreSQL.
Implement authentication.
Create candidate profiles.

Phase 2: Resume and AI

Implement resume upload.
Implement document extraction.
Integrate Ollama.
Build candidate profiling.

Phase 3: Job Discovery

Implement Greenhouse connector.
Implement Lever connector.
Implement Ashby connector.
Implement normalization.
Implement deduplication.

Phase 4: Job Matching

Integrate embeddings.
Configure pgvector.
Build ranking engine.
Build recommendation dashboard.

Phase 5: Applications

Integrate authorized email services.
Generate application emails.
Implement candidate approval.
Implement application tracking.

Phase 6: Browser Assistance

Integrate Playwright.
Implement permitted career-page adapters.
Implement application preparation.
Add manual fallback workflows.

Phase 7: Advanced Features

Cover letter generator.
Interview preparation.
Notifications.
Admin dashboard.

Phase 8: Quality and Release

Automated testing.
Security review.
Performance testing.
Documentation.
Production readiness.
15. Definition of Done

A feature is considered complete only when:

Its frontend interface exists.
Its backend API works.
Database persistence works.
Validation is implemented.
Error handling is implemented.
Authorization is implemented.
Tests are written and passing.
Documentation is updated.

Do not mark unfinished integrations as operational.

Clearly identify any external API credentials, company identifiers, permissions, or manual setup required.

16. Final Product Vision

The finished platform should allow a candidate to:

Create an account.
Upload a resume.
Build an AI-generated candidate profile.
Select countries and job preferences.
Automatically discover relevant job listings.
Receive AI-ranked opportunities.
Review missing skills and job compatibility.
Generate customized application emails and documents.
Approve and submit applications through supported channels.
Track every application.
Prepare for interviews.
Receive relevant job notifications.

The application must be modular, secure, maintainable, extensible, and primarily powered by local AI models using Ollama.