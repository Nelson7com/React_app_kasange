from dataclasses import dataclass
from datetime import datetime, timezone

import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import RefreshSession, Role, Teacher, User
from security import decode_access_token

oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")


@dataclass(frozen=True)
class AuthenticatedSession:
    user: User
    session_id: str | None


def _credentials_error() -> HTTPException:
    return HTTPException(
        status.HTTP_401_UNAUTHORIZED,
        "Token si sahihi au imekwisha muda",
        headers={"WWW-Authenticate": "Bearer"},
    )


def _password_change_required_error() -> HTTPException:
    return HTTPException(
        status.HTTP_403_FORBIDDEN,
        "Lazima ubadilishe password kabla ya kutumia mfumo",
    )


async def get_authenticated_session(
    token: str = Depends(oauth2_scheme),
    db: AsyncSession = Depends(get_db),
) -> AuthenticatedSession:
    try:
        payload = decode_access_token(token)
        subject = payload["sub"]
        token_role = payload["role"]
        token_version = payload.get("ver", 0)
        session_id = payload.get("sid")
        if (
            not isinstance(subject, str)
            or not subject.isdecimal()
            or not isinstance(token_role, str)
            or type(token_version) is not int
            or token_version < 0
            or (
                session_id is not None
                and (
                    not isinstance(session_id, str)
                    or len(session_id) != 32
                    or any(
                        character not in "0123456789abcdef"
                        for character in session_id
                    )
                )
            )
        ):
            raise ValueError("Invalid access token claims")
        user_id = int(subject)
    except (jwt.PyJWTError, KeyError, TypeError, ValueError):
        raise _credentials_error()

    user = await db.get(User, user_id)
    if (
        user is None
        or not user.is_active
        or token_role != user.role
        or token_version != user.token_version
    ):
        raise _credentials_error()
    if session_id is not None:
        active_session = await db.scalar(
            select(RefreshSession.jti)
            .where(
                RefreshSession.session_id == session_id,
                RefreshSession.user_id == user.id,
                RefreshSession.token_version == user.token_version,
                RefreshSession.expires_at > datetime.now(timezone.utc),
                RefreshSession.revoked_at.is_(None),
            )
            .limit(1)
        )
        if active_session is None:
            raise _credentials_error()
    return AuthenticatedSession(user=user, session_id=session_id)


async def get_current_user(
    session: AuthenticatedSession = Depends(get_authenticated_session),
) -> User:
    return session.user


async def get_current_portal_user(user: User = Depends(get_current_user)) -> User:
    if user.must_change_password:
        raise _password_change_required_error()
    return user


async def get_current_admin(user: User = Depends(get_current_user)) -> User:
    if user.must_change_password:
        raise _password_change_required_error()
    if user.role != Role.ADMIN:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ruhusa ya admin tu")
    return user


async def get_current_teacher(
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> Teacher:
    if user.must_change_password:
        raise _password_change_required_error()
    if user.role != Role.TEACHER:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Ruhusa ya mwalimu tu")
    result = await db.execute(select(Teacher).where(Teacher.user_id == user.id))
    teacher = result.scalar_one_or_none()
    if teacher is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Akaunti haina profile ya mwalimu")
    return teacher