from abc import ABC, abstractmethod
import base64
from datetime import datetime, timezone
from email.message import EmailMessage

import httpx
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.crypto import decrypt_secret, encrypt_secret
from app.models.audit import AuditLog
from app.models.application import EmailConnection
from app.schemas.application import EmailConnectionCreate

MAX_DAILY_EMAILS_PER_USER = 20


class BaseEmailProvider(ABC):
    @abstractmethod
    async def send_email(
        self,
        access_token: str,
        sender_email: str,
        recipient_email: str,
        subject: str,
        body: str,
    ) -> str:
        """Send an email and return a provider message/confirmation ID."""
        raise NotImplementedError


class GmailEmailProvider(BaseEmailProvider):
    async def send_email(
        self,
        access_token: str,
        sender_email: str,
        recipient_email: str,
        subject: str,
        body: str,
    ) -> str:
        msg = EmailMessage()
        msg["To"] = recipient_email
        msg["From"] = sender_email
        msg["Subject"] = subject
        msg.set_content(body)
        raw = base64.urlsafe_b64encode(msg.as_bytes()).decode("utf-8")

        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://gmail.googleapis.com/gmail/v1/users/me/messages/send",
                headers={"Authorization": f"Bearer {access_token}"},
                json={"raw": raw},
            )
            resp.raise_for_status()
            return f"gmail:{resp.json().get('id', 'sent')}"


class MicrosoftGraphEmailProvider(BaseEmailProvider):
    async def send_email(
        self,
        access_token: str,
        sender_email: str,
        recipient_email: str,
        subject: str,
        body: str,
    ) -> str:
        payload = {
            "message": {
                "subject": subject,
                "body": {"contentType": "Text", "content": body},
                "toRecipients": [{"emailAddress": {"address": recipient_email}}],
            },
            "saveToSentItems": True,
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(
                "https://graph.microsoft.com/v1.0/me/sendMail",
                headers={"Authorization": f"Bearer {access_token}"},
                json=payload,
            )
            resp.raise_for_status()
            return "microsoft:sent"


class MockEmailProvider(BaseEmailProvider):
    async def send_email(
        self,
        access_token: str,
        sender_email: str,
        recipient_email: str,
        subject: str,
        body: str,
    ) -> str:
        return f"mock:{sender_email}->{recipient_email}"


def get_email_provider(provider: str) -> BaseEmailProvider:
    if provider == "gmail":
        return GmailEmailProvider()
    if provider == "microsoft":
        return MicrosoftGraphEmailProvider()
    if provider == "mock":
        return MockEmailProvider()
    raise ValueError(f"Unsupported email provider: {provider}")


class EmailConnectionService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def list_connections(self, user_id: str) -> list[EmailConnection]:
        res = await self.db.execute(
            select(EmailConnection).where(EmailConnection.user_id == user_id)
        )
        return list(res.scalars().all())

    async def connect_email(self, user_id: str, payload: EmailConnectionCreate) -> EmailConnection:
        existing = (
            await self.db.execute(
                select(EmailConnection).where(
                    EmailConnection.user_id == user_id,
                    EmailConnection.provider == payload.provider,
                )
            )
        ).scalar_one_or_none()

        enc_access = encrypt_secret(payload.access_token)
        enc_refresh = encrypt_secret(payload.refresh_token) if payload.refresh_token else None

        if existing:
            existing.email_address = payload.email_address
            existing.encrypted_access_token = enc_access
            existing.encrypted_refresh_token = enc_refresh
            existing.scopes = payload.scopes
            existing.is_active = True
            conn = existing
        else:
            conn = EmailConnection(
                user_id=user_id,
                provider=payload.provider,
                email_address=payload.email_address,
                encrypted_access_token=enc_access,
                encrypted_refresh_token=enc_refresh,
                scopes=payload.scopes,
                is_active=True,
            )
            self.db.add(conn)

        self.db.add(
            AuditLog(
                user_id=user_id,
                action="email.connect",
                resource_type="email_connection",
                resource_id=payload.provider,
                details={"email_address": payload.email_address},
            )
        )
        await self.db.commit()
        await self.db.refresh(conn)
        return conn

    async def disconnect_email(self, user_id: str, connection_id: str) -> None:
        conn = (
            await self.db.execute(
                select(EmailConnection).where(
                    EmailConnection.id == connection_id,
                    EmailConnection.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if not conn:
            raise HTTPException(status_code=404, detail="Email connection not found.")
        await self.db.delete(conn)
        self.db.add(
            AuditLog(
                user_id=user_id,
                action="email.disconnect",
                resource_type="email_connection",
                resource_id=connection_id,
            )
        )
        await self.db.commit()

    async def send_authorized_email(
        self,
        user_id: str,
        recipient_email: str,
        subject: str,
        body: str,
        preferred_provider: str | None = None,
    ) -> str:
        if preferred_provider == "mock":
            return await MockEmailProvider().send_email(
                "mock", "candidate@local.test", recipient_email, subject, body
            )

        stmt = select(EmailConnection).where(
            EmailConnection.user_id == user_id,
            EmailConnection.is_active.is_(True),
        )
        if preferred_provider:
            stmt = stmt.where(EmailConnection.provider == preferred_provider)

        conn = (await self.db.execute(stmt.limit(1))).scalar_one_or_none()
        if not conn:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No active authorized email connection found. Connect Gmail or Microsoft Graph first.",
            )

        now = datetime.now(timezone.utc)
        if conn.last_sent_at:
            last_sent = conn.last_sent_at
            if last_sent.tzinfo is None:
                last_sent = last_sent.replace(tzinfo=timezone.utc)
            if last_sent.date() != now.date():
                conn.daily_sent_count = 0

        if conn.daily_sent_count >= MAX_DAILY_EMAILS_PER_USER:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"Daily email sending limit ({MAX_DAILY_EMAILS_PER_USER}) reached.",
            )

        access_token = decrypt_secret(conn.encrypted_access_token)
        provider = get_email_provider(conn.provider)
        confirmation = await provider.send_email(
            access_token=access_token,
            sender_email=conn.email_address,
            recipient_email=recipient_email,
            subject=subject,
            body=body,
        )
        conn.daily_sent_count += 1
        conn.last_sent_at = now
        await self.db.flush()
        return confirmation
