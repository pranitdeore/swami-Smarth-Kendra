"""Security helpers: password hashing (stdlib scrypt) and session tokens.

`hashlib.scrypt` is used instead of bcrypt/argon2 so the project has no native
build dependency; scrypt is a memory-hard KDF recommended by OWASP.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets

_SCRYPT_N = 2**14
_SCRYPT_R = 8
_SCRYPT_P = 1
_KEY_LEN = 32


def hash_password(password: str) -> str:
    if not password or len(password) < 8:
        raise ValueError("Password must be at least 8 characters")
    salt = secrets.token_bytes(16)
    key = hashlib.scrypt(
        password.encode("utf-8"), salt=salt, n=_SCRYPT_N, r=_SCRYPT_R, p=_SCRYPT_P, dklen=_KEY_LEN
    )
    return "scrypt${}${}${}${}".format(
        _SCRYPT_N,
        _SCRYPT_R,
        _SCRYPT_P,
        base64.b64encode(salt + key).decode("ascii"),
    )


def verify_password(password: str, encoded: str) -> bool:
    try:
        scheme, n, r, p, blob = encoded.split("$")
        if scheme != "scrypt":
            return False
        raw = base64.b64decode(blob)
        salt, expected = raw[:16], raw[16:]
        key = hashlib.scrypt(
            password.encode("utf-8"),
            salt=salt,
            n=int(n),
            r=int(r),
            p=int(p),
            dklen=len(expected),
        )
        return hmac.compare_digest(key, expected)
    except Exception:  # malformed hash never authenticates
        return False


def new_session_token() -> str:
    return secrets.token_urlsafe(32)


def token_digest(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def constant_time_equals(a: str, b: str) -> bool:
    return hmac.compare_digest(a.encode("utf-8"), b.encode("utf-8"))

_TEMP_ALPHABET = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_temporary_password(length: int = 10) -> str:
    """Readable temporary password for a new/reset staff account.

    Shown to the admin exactly once; only the scrypt hash is stored. The account
    is forced to change it on first login.
    """
    body = "".join(secrets.choice(_TEMP_ALPHABET) for _ in range(length))
    return f"Seva-{body}"
