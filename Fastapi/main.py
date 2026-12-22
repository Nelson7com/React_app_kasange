from contextlib import asynccontextmanager
import os
from fastapi import FastAPI, HTTPException, status
from starlette.middleware.base import BaseHTTPMiddleware
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, text
from sqlalchemy.exc import SQLAlchemyError
import models  
from admin import router as admin_router
from auth import router as auth_router
from Config import ADMIN_EMAIL, ADMIN_PASSWORD
from database import (
    AsyncSessionFactory,
    Base,
    engine,
)
from models import Role, SchoolClass, Subject, User
from security import hash_password, verify_password
from login_limiter import startup_login_limiter, shutdown_login_limiter
from teachers import router as teacher_router
from compat import router as compat_router

async def seed_admin() -> None:
    async with AsyncSessionFactory() as session:
        if ADMIN_EMAIL and ADMIN_PASSWORD:
            existing = await session.scalar(select(User).where(User.role == Role.ADMIN).limit(1))
            if existing is None:
                session.add(
                    User(
                        email=ADMIN_EMAIL.lower(),
                        hashed_password=hash_password(ADMIN_PASSWORD),
                        role=Role.ADMIN,
                        must_change_password=True,
                    )
                )
            elif verify_password(ADMIN_PASSWORD, existing.hashed_password):
                existing.must_change_password = True
            await session.commit()

    async with AsyncSessionFactory() as session:
        if await session.scalar(select(SchoolClass).limit(1)) is None:
            session.add_all([
                SchoolClass(name="Form 1A"),
                SchoolClass(name="Form 1B"),
                SchoolClass(name="Form 1C"),
                SchoolClass(name="Form 1D"),
                SchoolClass(name="Form 2A"),
                SchoolClass(name="Form 2B"),
                SchoolClass(name="Form 2C"),
                SchoolClass(name="Form 2D"),
                SchoolClass(name="Form 2E"),
                SchoolClass(name="Form 3A"),
                SchoolClass(name="Form 3B"),
                SchoolClass(name="Form 3C"),
                SchoolClass(name="Form 3D"),
                SchoolClass(name="Form 3E"),
                SchoolClass(name="Form 4A"),
                SchoolClass(name="Form 4B"),
                SchoolClass(name="Form 4C"),
                SchoolClass(name="Form 4D"),
            ])
        if await session.scalar(select(Subject).limit(1)) is None:
            session.add_all([
                Subject(name="Mathematics"),
                Subject(name="English"),
                Subject(name="Kiswahili"),
                Subject(name="Biology"),
                Subject(name="Computer"),
                Subject(name="Historia ya Tanzania"),
                Subject(name="Physics"),
                Subject(name="Chemistry"),
                Subject(name="Geography"),
                Subject(name="Others"),
            ])
        await session.commit()
@asynccontextmanager
async def lifespan(app: FastAPI):
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
    await startup_login_limiter()
    await seed_admin()
    yield
    await shutdown_login_limiter()
    await engine.dispose()
app = FastAPI(title="Kasange Academic - Mfumo wa Matokeo", lifespan=lifespan)


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        response = await call_next(request)
        response.headers["X-Content-Type-Options"] = "nosniff"
        response.headers["X-Frame-Options"] = "DENY"
        response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
        response.headers["Permissions-Policy"] = "camera=(), microphone=(), geolocation=()"
        response.headers["Cross-Origin-Opener-Policy"] = "same-origin"
        return response


app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.include_router(auth_router)
app.include_router(teacher_router)
app.include_router(admin_router)
app.include_router(compat_router)

@app.get("/", tags=["Health"])
async def root():
    return {"status": "ok", "app": "Kasange Academic"}

@app.get("/health", tags=["Health"])
async def health():
    try:
        async with engine.connect() as connection:
            await connection.execute(text("SELECT 1"))
    except SQLAlchemyError as error:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            "Database haipatikani",
        ) from error
    return {"status": "ok", "app": "Kasange Academic", "database": "ok"}