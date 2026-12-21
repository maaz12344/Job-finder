from fastapi import APIRouter

from app.api.v1 import admin_sources, ai, auth, candidates, health, jobs, resumes

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(candidates.router)
api_router.include_router(resumes.router)
api_router.include_router(ai.router)
api_router.include_router(jobs.router)
api_router.include_router(admin_sources.router)
