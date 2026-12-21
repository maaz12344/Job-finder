from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.country import SupportedCountry

DEFAULT_COUNTRIES = [
    {"code": "IN", "name": "India", "default_currency": "INR", "is_remote_region": False},
    {"code": "US", "name": "United States", "default_currency": "USD", "is_remote_region": False},
    {"code": "UK", "name": "United Kingdom", "default_currency": "GBP", "is_remote_region": False},
    {"code": "CA", "name": "Canada", "default_currency": "CAD", "is_remote_region": False},
    {"code": "DE", "name": "Germany", "default_currency": "EUR", "is_remote_region": False},
    {"code": "NL", "name": "Netherlands", "default_currency": "EUR", "is_remote_region": False},
    {"code": "AU", "name": "Australia", "default_currency": "AUD", "is_remote_region": False},
    {"code": "SG", "name": "Singapore", "default_currency": "SGD", "is_remote_region": False},
    {"code": "AE", "name": "UAE", "default_currency": "AED", "is_remote_region": False},
    {"code": "REMOTE", "name": "Worldwide Remote", "default_currency": "USD", "is_remote_region": True},
]


async def seed_supported_countries(db: AsyncSession) -> None:
    """Insert initial supported countries if they do not already exist."""
    result = await db.execute(select(SupportedCountry.code))
    existing_codes = set(result.scalars().all())

    added = False
    for item in DEFAULT_COUNTRIES:
        if item["code"] not in existing_codes:
            db.add(SupportedCountry(**item, is_active=True))
            added = True

    if added:
        await db.commit()
