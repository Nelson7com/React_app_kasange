from datetime import datetime, timedelta, timezone
from uuid import uuid4
import bcrypt
import jwt
from Config import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    ALGORITHM,
    REFRESH_TOKEN_EXPIRE_DAYS,
    SECRET_KEY,
)

def hash_password(password: str) -> str:
    encoded = password.encode("utf-8")
    if len(encoded) > 72:
        raise ValueError("Password cannot exceed 72 UTF-8 bytes")
    return bcrypt.hashpw(encoded, bcrypt.gensalt()).decode()

def verify_password(password: str, hashed: str) -> bool:
    try:
        encoded = password.encode("utf-8")
        return len(encoded) <= 72 and bcrypt.checkpw(encoded, hashed.encode())
    except (ValueError, TypeError):
        return False

def create_access_token(
    user_id: int,
    role: str,
    token_version: int = 0,
    session_id: str | None = None,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": str(user_id),
        "role": role,
        "ver": token_version,
        "type": "access",
        "exp": expire,
    }
    if session_id is not None:
        payload["sid"] = session_id
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def create_refresh_token(
    user_id: int,
    role: str,
    token_version: int = 0,
    session_id: str | None = None,
) -> str:
    expire = datetime.now(timezone.utc) + timedelta(days=REFRESH_TOKEN_EXPIRE_DAYS)
    payload = {
        "sub": str(user_id),
        "role": role,
        "ver": token_version,
        "type": "refresh",
        "jti": uuid4().hex,
        "sid": session_id or uuid4().hex,
        "exp": expire,
    }
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


def decode_refresh_token(token: str) -> dict:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    jti = payload.get("jti")
    if (
        payload.get("type") != "refresh"
        or not isinstance(jti, str)
        or not jti
    ):
        raise jwt.InvalidTokenError("Refresh token invalid")
    session_id = payload.get("sid", jti)
    if (
        not isinstance(session_id, str)
        or len(session_id) != 32
        or any(character not in "0123456789abcdef" for character in session_id)
    ):
        raise jwt.InvalidTokenError("Refresh token session invalid")
    payload["sid"] = session_id
    return payload

def decode_access_token(token: str) -> dict:
    payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
    if payload.get("type") != "access":
        raise jwt.InvalidTokenError("Access token invalid")
    return payload