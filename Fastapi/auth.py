import jwt
from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import AuthenticatedSession, get_authenticated_session, get_current_user
from models import User
from schema import ChangePassword
from security import (
    create_access_token,
    decode_refresh_token,
    hash_password,
    verify_password,
)
from login_limiter import (
    check_auth_limit,
    clear_auth_failures,
    record_auth_failure,
)
from token_sessions import (
    RefreshConsumeResult,
    consume_refresh_token,
    issue_refresh_token,
    revoke_refresh_session,
    revoke_user_refresh_sessions,
)

router = APIRouter(prefix="/auth", tags=["Auth"])


class RefreshRequest(BaseModel):
    refresh_token: str = Field(min_length=1, max_length=4096)


@router.post("/change-password")
async def change_password(
    data: ChangePassword,
    db: AsyncSession = Depends(get_db),
    user: User = Depends(get_current_user),
):
    await check_auth_limit(user.email, "password")
    if not verify_password(data.old_password, user.hashed_password):
        await record_auth_failure(user.email, "password")
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password ya zamani si sahihi")
    if verify_password(data.new_password, user.hashed_password):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Password mpya lazima itofautiane na ya zamani")
    await clear_auth_failures(user.email, "password")
    user.hashed_password = hash_password(data.new_password)
    user.must_change_password = False
    user.token_version += 1
    await revoke_user_refresh_sessions(db, user.id)
    refresh_token, session_id = await issue_refresh_token(db, user)
    await db.commit()
    return {
        "access_token": create_access_token(
            user.id,
            user.role,
            user.token_version,
            session_id=session_id,
        ),
        "refresh_token": refresh_token,
        "token_type": "bearer",
    }


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    db: AsyncSession = Depends(get_db),
    session: AuthenticatedSession = Depends(get_authenticated_session),
) -> None:
    if session.session_id is None:
        session.user.token_version += 1
        return
    await revoke_refresh_session(
        db,
        session.session_id,
        session.user.id,
        session.user.token_version,
    )


@router.post("/refresh")
async def refresh_token(
    data: RefreshRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
):
    client_ip = request.client.host if request.client else "unknown"
    await check_auth_limit(client_ip, "refresh")
    try:
        payload = decode_refresh_token(data.refresh_token)
        user_id = int(payload["sub"])
        token_version = int(payload["ver"])
        jti = payload["jti"]
        session_id = payload["sid"]
    except (jwt.PyJWTError, KeyError, TypeError, ValueError):
        await record_auth_failure(client_ip, "refresh")
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Refresh token si sahihi au umeisha muda",
        )
    user = await db.get(User, user_id)
    if (
        user is None
        or not user.is_active
        or token_version != user.token_version
    ):
        await record_auth_failure(client_ip, "refresh")
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Refresh token si sahihi au umeisha muda",
        )
    result = await consume_refresh_token(db, jti, user_id, token_version)
    if result is RefreshConsumeResult.REPLAYED:
        await db.commit()
        await record_auth_failure(client_ip, "refresh")
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Refresh token imetumika tena; session imebatilishwa",
        )
    if result is not RefreshConsumeResult.CONSUMED:
        await record_auth_failure(client_ip, "refresh")
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Refresh token tayari imetumika au imebatilishwa",
        )
    await clear_auth_failures(client_ip, "refresh")
    next_refresh_token, session_id = await issue_refresh_token(
        db,
        user,
        session_id=session_id,
    )
    return {
        "access_token": create_access_token(
            user.id,
            user.role,
            user.token_version,
            session_id=session_id,
        ),
        "refresh_token": next_refresh_token,
        "token_type": "bearer",
        "role": user.role,
    }