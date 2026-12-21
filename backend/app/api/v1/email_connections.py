from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.user import User, UserRole
from app.schemas.application import EmailConnectionCreate, EmailConnectionResponse
from app.schemas.auth import MessageResponse
from app.services.email_service import EmailConnectionService

router = APIRouter(prefix="/email-connections", tags=["Email Connections"])


@router.get("", response_model=list[EmailConnectionResponse])
async def list_email_connections(
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> list[EmailConnectionResponse]:
    conns = await EmailConnectionService(db).list_connections(current_user.id)
    return [EmailConnectionResponse.model_validate(c) for c in conns]


@router.post("/connect", response_model=EmailConnectionResponse, status_code=201)
async def connect_email(
    payload: EmailConnectionCreate,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> EmailConnectionResponse:
    conn = await EmailConnectionService(db).connect_email(current_user.id, payload)
    return EmailConnectionResponse.model_validate(conn)


@router.delete("/{connection_id}", response_model=MessageResponse)
async def disconnect_email(
    connection_id: str,
    current_user: User = Depends(require_roles(UserRole.CANDIDATE)),
    db: AsyncSession = Depends(get_db),
) -> MessageResponse:
    await EmailConnectionService(db).disconnect_email(current_user.id, connection_id)
    return MessageResponse(message="Email connection disconnected.")
