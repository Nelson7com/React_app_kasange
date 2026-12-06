from collections import defaultdict
from datetime import datetime, timedelta
from hashlib import sha256

from fastapi import HTTPException, status

from Config import REDIS_URL

MAX_ATTEMPTS = 5
WINDOW_SECONDS = 15 * 60
LOCK_SECONDS = 15 * 60

_failures: dict[str, list[datetime]] = defaultdict(list)
_locked_until: dict[str, datetime] = {}
_redis = None


def _key(identifier: str, scope: str, kind: str) -> str:
    digest = sha256(identifier.encode("utf-8")).hexdigest()
    return f"{scope}:{kind}:{digest}"


def configure_login_limiter(redis_client=None) -> None:
    global _redis
    _redis = redis_client


async def startup_login_limiter() -> None:
    if not REDIS_URL:
        configure_login_limiter()
        return
    from redis.asyncio import Redis

    client = Redis.from_url(REDIS_URL, decode_responses=True)
    await client.ping()
    configure_login_limiter(client)


async def shutdown_login_limiter() -> None:
    if _redis is not None:
        await _redis.aclose()
        configure_login_limiter()


async def check_auth_limit(identifier: str, scope: str) -> None:
    lock_key = _key(identifier, scope, "lock")
    if _redis is not None:
        ttl = await _redis.ttl(lock_key)
        if ttl > 0:
            _raise_locked(ttl)
        return

    now = datetime.now()
    until = _locked_until.get(lock_key)
    if until and now < until:
        _raise_locked(int((until - now).total_seconds()) + 1)
    if until and now >= until:
        _locked_until.pop(lock_key, None)
        _failures.pop(_key(identifier, scope, "failures"), None)
    failure_key = _key(identifier, scope, "failures")
    _failures[failure_key] = [
        timestamp
        for timestamp in _failures.get(failure_key, [])
        if now - timestamp < timedelta(seconds=WINDOW_SECONDS)
    ]


async def record_auth_failure(identifier: str, scope: str) -> None:
    failure_key = _key(identifier, scope, "failures")
    lock_key = _key(identifier, scope, "lock")
    if _redis is not None:
        count = await _redis.incr(failure_key)
        if count == 1:
            await _redis.expire(failure_key, WINDOW_SECONDS)
        if count >= MAX_ATTEMPTS:
            await _redis.set(lock_key, "1", ex=LOCK_SECONDS)
        return

    now = datetime.now()
    _failures[failure_key].append(now)
    if len(_failures[failure_key]) >= MAX_ATTEMPTS:
        _locked_until[lock_key] = now + timedelta(seconds=LOCK_SECONDS)


async def clear_auth_failures(identifier: str, scope: str) -> None:
    failure_key = _key(identifier, scope, "failures")
    lock_key = _key(identifier, scope, "lock")
    if _redis is not None:
        await _redis.delete(failure_key, lock_key)
        return
    _failures.pop(failure_key, None)
    _locked_until.pop(lock_key, None)


async def check_login_limit(email: str) -> None:
    await check_auth_limit(email, "login")


async def record_login_failure(email: str) -> None:
    await record_auth_failure(email, "login")


async def clear_login_failures(email: str) -> None:
    await clear_auth_failures(email, "login")


def _raise_locked(seconds: int) -> None:
    raise HTTPException(
        status.HTTP_429_TOO_MANY_REQUESTS,
        f"Jaribu tena baada ya sekunde {seconds}",
        headers={"Retry-After": str(seconds)},
    )
