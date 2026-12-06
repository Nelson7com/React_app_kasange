from datetime import datetime, timezone
from enum import Enum
from uuid import uuid4

from sqlalchemy import delete, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from models import RefreshSession, User
from security import create_refresh_token, decode_refresh_token


class RefreshConsumeResult(Enum):
    CONSUMED = "consumed"
    REPLAYED = "replayed"
    INVALID = "invalid"


async def cleanup_expired_refresh_sessions(
    db: AsyncSession,
    batch_size: int = 500,
) -> int:
    now = datetime.now(timezone.utc)
    expired_jtis = (
        await db.scalars(
            select(RefreshSession.jti)
            .where(RefreshSession.expires_at <= now)
            .order_by(RefreshSession.expires_at)
            .limit(batch_size)
        )
    ).all()
    if not expired_jtis:
        return 0
    result = await db.execute(
        delete(RefreshSession).where(RefreshSession.jti.in_(expired_jtis))
    )
    return int(result.rowcount or 0)


async def issue_refresh_token(
    db: AsyncSession,
    user: User,
    session_id: str | None = None,
) -> tuple[str, str]:
    await cleanup_expired_refresh_sessions(db)
    session_id = session_id or uuid4().hex
    token = create_refresh_token(
        user.id,
        user.role,
        user.token_version,
        session_id=session_id,
    )
    claims = decode_refresh_token(token)
    expires_at = datetime.fromtimestamp(float(claims["exp"]), timezone.utc)
    db.add(
        RefreshSession(
            jti=claims["jti"],
            session_id=session_id,
            user_id=user.id,
            token_version=user.token_version,
            expires_at=expires_at,
        )
    )
    await db.flush()
    return token, session_id


async def consume_refresh_token(
    db: AsyncSession,
    jti: str,
    user_id: int,
    token_version: int,
) -> RefreshConsumeResult:
    now = datetime.now(timezone.utc)
    result = await db.execute(
        update(RefreshSession)
        .where(
            RefreshSession.jti == jti,
            RefreshSession.user_id == user_id,
            RefreshSession.token_version == token_version,
            RefreshSession.expires_at > now,
            RefreshSession.consumed_at.is_(None),
            RefreshSession.revoked_at.is_(None),
        )
        .values(consumed_at=now)
    )
    if result.rowcount == 1:
        return RefreshConsumeResult.CONSUMED

    consumed_session = await db.scalar(
        select(RefreshSession).where(
            RefreshSession.jti == jti,
            RefreshSession.user_id == user_id,
            RefreshSession.token_version == token_version,
            RefreshSession.expires_at > now,
            RefreshSession.consumed_at.is_not(None),
            RefreshSession.revoked_at.is_(None),
        )
    )
    if consumed_session is None:
        return RefreshConsumeResult.INVALID

    await db.execute(
        update(RefreshSession)
        .where(
            RefreshSession.session_id == consumed_session.session_id,
            RefreshSession.revoked_at.is_(None),
        )
        .values(revoked_at=now)
    )
    return RefreshConsumeResult.REPLAYED


async def revoke_refresh_session(
    db: AsyncSession,
    session_id: str,
    user_id: int,
    token_version: int,
) -> None:
    await db.execute(
        update(RefreshSession)
        .where(
            RefreshSession.session_id == session_id,
            RefreshSession.user_id == user_id,
            RefreshSession.token_version == token_version,
            RefreshSession.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(timezone.utc))
    )


async def revoke_user_refresh_sessions(db: AsyncSession, user_id: int) -> None:
    await db.execute(
        update(RefreshSession)
        .where(
            RefreshSession.user_id == user_id,
            RefreshSession.revoked_at.is_(None),
        )
        .values(revoked_at=datetime.now(timezone.utc))
    )
