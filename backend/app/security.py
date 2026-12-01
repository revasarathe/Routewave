"""Security utilities: redaction, untrusted data sanitization, and operator auth context."""

import re
from typing import Any, Dict, Optional

from fastapi import Header
from pydantic import BaseModel


SENSITIVE_KEYS = {
    "api_key",
    "openrouter_api_key",
    "authorization",
    "token",
    "secret",
    "password",
    "bearer",
}

INJECTION_PATTERNS = [
    re.compile(r"(?i)ignore\s+(all\s+)?previous\s+instructions"),
    re.compile(r"(?i)system\s+prompt\s*:"),
    re.compile(r"(?i)you\s+are\s+now\s+"),
    re.compile(r"(?i)<\s*/?\s*system\s*>"),
]


class OperatorContext(BaseModel):
    """Auth-ready operator identity context."""

    operator_id: str = "mgr-01"
    name: str = "Operations Manager"
    role: str = "manager"
    authenticated: bool = True


async def get_current_operator(
    x_operator_name: Optional[str] = Header(default=None),
    x_operator_role: Optional[str] = Header(default=None),
) -> OperatorContext:
    """Dependency ready to swap in JWT/OAuth verification without changing route signatures."""
    name = sanitize_plain_text(x_operator_name, max_len=80) if x_operator_name else "Operations Manager"
    role = sanitize_plain_text(x_operator_role, max_len=32) if x_operator_role else "manager"
    if role not in {"manager", "dispatcher", "viewer"}:
        role = "manager"
    return OperatorContext(name=name or "Operations Manager", role=role)


def sanitize_plain_text(value: Optional[str], max_len: int = 500) -> str:
    """Strip control characters and truncate text safely."""
    if not value:
        return ""
    cleaned = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", " ", str(value))
    return cleaned.strip()[:max_len]


def sanitize_untrusted_text(value: Optional[str], max_len: int = 400) -> str:
    """Sanitize external API strings so untrusted payloads cannot inject prompt instructions."""
    cleaned = sanitize_plain_text(value, max_len=max_len)
    for pattern in INJECTION_PATTERNS:
        cleaned = pattern.sub("[filtered]", cleaned)
    return cleaned


def redact_sensitive(data: Any) -> Any:
    """Recursively mask any sensitive key/value pairs before logging or returning to clients."""
    if isinstance(data, dict):
        sanitized: Dict[str, Any] = {}
        for k, v in data.items():
            lower_k = str(k).lower()
            if any(sensitive in lower_k for sensitive in SENSITIVE_KEYS):
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = redact_sensitive(v)
        return sanitized
    if isinstance(data, list):
        return [redact_sensitive(item) for item in data]
    if isinstance(data, str):
        # Mask accidental OpenRouter / Bearer tokens if present in raw strings
        masked = re.sub(r"sk-or-v1-[A-Za-z0-9_-]{10,}", "[REDACTED_OPENROUTER_KEY]", data)
        masked = re.sub(r"(?i)bearer\s+[A-Za-z0-9._-]{12,}", "Bearer [REDACTED]", masked)
        return masked
    return data
