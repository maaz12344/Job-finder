from datetime import datetime, timezone
from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.automation import Notification, NotificationPreference
from app.schemas.phase6 import NotificationPreferenceUpdate


class NotificationService:
    def __init__(self, db: AsyncSession) -> None:
        self.db = db

    async def create_notification(
        self,
        user_id: str,
        category: str,
        title: str,
        message: str,
        link: str | None = None,
    ) -> Notification:
        notif = Notification(
            user_id=user_id,
            category=category,
            title=title,
            message=message,
            link=link,
        )
        self.db.add(notif)
        await self.db.commit()
        await self.db.refresh(notif)
        return notif

    async def list_notifications(self, user_id: str, unread_only: bool = False) -> list[Notification]:
        stmt = select(Notification).where(Notification.user_id == user_id)
        if unread_only:
            stmt = stmt.where(Notification.is_read.is_(False))
        stmt = stmt.order_by(Notification.created_at.desc()).limit(100)
        return list((await self.db.execute(stmt)).scalars().all())

    async def mark_read(self, user_id: str, notification_id: str) -> Notification:
        notif = (
            await self.db.execute(
                select(Notification).where(
                    Notification.id == notification_id,
                    Notification.user_id == user_id,
                )
            )
        ).scalar_one_or_none()
        if not notif:
            raise HTTPException(status_code=404, detail="Notification not found.")
        notif.is_read = True
        notif.read_at = datetime.now(timezone.utc)
        await self.db.commit()
        await self.db.refresh(notif)
        return notif

    async def mark_all_read(self, user_id: str) -> int:
        unread = await self.list_notifications(user_id, unread_only=True)
        now = datetime.now(timezone.utc)
        for item in unread:
            item.is_read = True
            item.read_at = now
        if unread:
            await self.db.commit()
        return len(unread)

    async def get_or_create_preferences(self, user_id: str) -> NotificationPreference:
        pref = (
            await self.db.execute(
                select(NotificationPreference).where(NotificationPreference.user_id == user_id)
            )
        ).scalar_one_or_none()
        if not pref:
            pref = NotificationPreference(user_id=user_id)
            self.db.add(pref)
            await self.db.commit()
            await self.db.refresh(pref)
        return pref

    async def update_preferences(
        self, user_id: str, payload: NotificationPreferenceUpdate
    ) -> NotificationPreference:
        pref = await self.get_or_create_preferences(user_id)
        for field, value in payload.model_dump(exclude_unset=True).items():
            setattr(pref, field, value)
        await self.db.commit()
        await self.db.refresh(pref)
        return pref
