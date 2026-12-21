import base64
import hashlib
from cryptography.fernet import Fernet

from app.core.config import get_settings

settings = get_settings()


def _get_fernet() -> Fernet:
    configured = getattr(settings, "ENCRYPTION_KEY", "") or ""
    if configured:
        key_bytes = configured.encode("utf-8")
    else:
        # Derive a deterministic 32-byte Fernet key from SECRET_KEY for local dev
        digest = hashlib.sha256(settings.SECRET_KEY.encode("utf-8")).digest()
        key_bytes = base64.urlsafe_b64encode(digest)
    return Fernet(key_bytes)


def encrypt_secret(plaintext: str) -> str:
    """Encrypt sensitive credentials such as OAuth tokens before DB persistence."""
    return _get_fernet().encrypt(plaintext.encode("utf-8")).decode("utf-8")


def decrypt_secret(ciphertext: str) -> str:
    """Decrypt stored OAuth tokens."""
    return _get_fernet().decrypt(ciphertext.encode("utf-8")).decode("utf-8")
