from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from activity_audit import record_activity
from database import get_db
from deps import get_current_admin
from models import Student, Teacher, User
from schema import (
    AdminTeacherUpdate,
    StudentProfile,
    TeacherDetail,
    TeacherRead,
)
from service import build_student_profile

router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(get_current_admin)],
)


# ---------- Walimu ----------
@router.get("/teachers/{teacher_id}", response_model=TeacherDetail)
async def get_teacher(teacher_id: int, db: AsyncSession = Depends(get_db)):
    teacher = await db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwalimu hajapatikana")
    detail = TeacherDetail.model_validate(teacher)
    detail.students_count = (
        await db.scalar(select(func.count(Student.id)).where(Student.teacher_id == teacher_id))
    ) or 0
    return detail


@router.patch("/teachers/{teacher_id}", response_model=TeacherRead)
async def update_teacher(
    teacher_id: int,
    data: AdminTeacherUpdate,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    """Hariri taarifa za mwalimu au zima/washa akaunti yake (`is_active`)."""
    teacher = await db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwalimu hajapatikana")
    changes = data.model_dump(exclude_unset=True)
    is_active = changes.get("is_active")
    if is_active is not None and teacher.user.is_active != is_active:
        teacher.user.is_active = is_active
        teacher.user.token_version += 1
    for field in ("full_name", "phone", "address", "subject"):
        if field in changes and not (changes[field] is None and field in ("full_name", "phone")):
            setattr(teacher, field, changes[field])
    await db.flush()
    details: dict[str, object] = {"fields": sorted(changes)}
    if is_active is not None:
        details["active"] = is_active
    record_activity(
        db,
        admin.id,
        "teacher.updated",
        "teacher",
        teacher.id,
        details,
    )
    await db.refresh(teacher)
    return teacher


# ---------- Wanafunzi (angalia tu) ----------
@router.get("/students/{student_id}/profile", response_model=StudentProfile)
async def get_student_profile(
    student_id: int,
    term: int | None = Query(default=None, ge=1, le=3),
    year: int | None = None,
    db: AsyncSession = Depends(get_db),
):
    """Profile ya mwanafunzi na matokeo yaliyotumwa na mwalimu tu."""
    student = await db.get(Student, student_id)
    if student is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwanafunzi hajapatikana")
    return await build_student_profile(
        db, student, only_submitted=True, term=term, year=year
    )
