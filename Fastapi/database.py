from collections.abc import AsyncGenerator

from sqlalchemy import event, inspect
from sqlalchemy.engine import Connection
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from Config import DATABASE_URL



engine_kwargs: dict = {"echo": False, "pool_pre_ping": True}
if not DATABASE_URL.startswith("sqlite"):
    engine_kwargs.update(pool_size=20, max_overflow=10)

engine = create_async_engine(DATABASE_URL, **engine_kwargs)

if DATABASE_URL.startswith("sqlite"):
    @event.listens_for(engine.sync_engine, "connect")
    def _enable_sqlite_foreign_keys(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()


def ensure_sqlite_assignment_indexes(connection: Connection) -> None:
    inspector = inspect(connection)
    existing = {
        tuple(sorted(index["column_names"]))
        for index in inspector.get_indexes("teacher_assignments")
        if index["unique"]
    }
    existing.update(
        tuple(sorted(constraint["column_names"]))
        for constraint in inspector.get_unique_constraints("teacher_assignments")
    )
    required = {
        ("class_id", "teacher_id"): (
            "uq_teacher_assignment_class",
            "teacher_id, class_id",
        ),
        ("subject_id", "teacher_id"): (
            "uq_teacher_assignment_subject",
            "teacher_id, subject_id",
        ),
    }
    for columns, (index_name, index_columns) in required.items():
        if columns not in existing:
            connection.exec_driver_sql(
                f"CREATE UNIQUE INDEX IF NOT EXISTS {index_name} "
                f"ON teacher_assignments ({index_columns})"
            )


def ensure_user_auth_columns(connection: Connection) -> None:
    columns = {column["name"] for column in inspect(connection).get_columns("users")}
    if connection.dialect.name == "postgresql":
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS "
            "must_change_password BOOLEAN NOT NULL DEFAULT FALSE"
        )
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN IF NOT EXISTS "
            "token_version INTEGER NOT NULL DEFAULT 0"
        )
        return
    if connection.dialect.name != "sqlite":
        raise RuntimeError(f"Unsupported database migration dialect: {connection.dialect.name}")
    if "must_change_password" not in columns:
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN must_change_password BOOLEAN NOT NULL DEFAULT 0"
        )
    if "token_version" not in columns:
        connection.exec_driver_sql(
            "ALTER TABLE users ADD COLUMN token_version INTEGER NOT NULL DEFAULT 0"
        )


class Base(DeclarativeBase):
    pass


AsyncSessionFactory = async_sessionmaker(
    bind=engine,
    class_=AsyncSession,
    expire_on_commit=False,
)


async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with AsyncSessionFactory() as session:
        try:
            yield session
            await session.commit()
        except Exception:
            await session.rollback()
            raise