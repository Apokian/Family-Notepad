import base64
import secrets

from .config import settings


def auth_enabled() -> bool:
    return bool(settings.auth_username and settings.auth_password)


def check_credentials(header_value: str | None) -> bool:
    """Validate a raw `Authorization` header value against the configured
    shared username/password. Shared by the HTTP middleware and the
    WebSocket handshake check below."""
    if not header_value or not header_value.lower().startswith("basic "):
        return False
    try:
        decoded = base64.b64decode(header_value.split(" ", 1)[1]).decode("utf-8")
        username, _, password = decoded.partition(":")
    except Exception:
        return False
    return secrets.compare_digest(username, settings.auth_username) and secrets.compare_digest(
        password, settings.auth_password
    )
