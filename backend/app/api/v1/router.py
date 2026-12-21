from fastapi import APIRouter

from app.api.v1 import (
    admin_governance,
    admin_sources,
    ai,
    applications,
    auth,
    candidates,
    email_connections,
    extension,
    health,
    jobs,
    notifications,
    recruiter,
    resumes,
)

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(candidates.router)
api_router.include_router(resumes.router)
api_router.include_router(ai.router)
api_router.include_router(jobs.router)
api_router.include_router(admin_sources.router)
api_router.include_router(admin_governance.router)
api_router.include_router(recruiter.router)
api_router.include_router(applications.router)
api_router.include_router(email_connections.router)
api_router.include_router(notifications.router)
api_router.include_router(extension.router)
