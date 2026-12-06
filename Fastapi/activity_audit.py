from sqlalchemy.ext.asyncio import AsyncSession

from models import ActivityAudit


def record_activity(
    db: AsyncSession,
    actor_id: int,
    action: str,
    entity_type: str,
    entity_id: int | None,
    details: dict[str, object] | None = None,
) -> None:
    db.add(
        ActivityAudit(
            actor_id=actor_id,
            action=action,
            entity_type=entity_type,
            entity_id=entity_id,
            details=details,
        )
    )
