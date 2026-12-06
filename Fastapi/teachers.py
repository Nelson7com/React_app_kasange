from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from activity_audit import record_activity
from database import get_db
from deps import get_current_teacher
from grade import compute_grade
from models import (
    Result,
    ResultAudit,
    ResultStatus,
    SchoolClass,
    Student,
    Teacher,
    TeacherAssignment,
)
from schema import (
    ResultRead,
    ResultUpdate,
    StudentProfile,
    StudentRead,
    StudentUpdate,
    TeacherRead,
    TeacherUpdate,
)
from service import build_student_profile

router = APIRouter(prefix="/teacher", tags=["Mwalimu"])


# ---------- Helpers ----------
async def _owned_student(db: AsyncSession, teacher: Teacher, student_id: int) -> Student:
    student = await db.get(Student, student_id)
    if student is None or student.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwanafunzi hajapatikana")
    return student


async def _owned_result(db: AsyncSession, teacher: Teacher, result_id: int) -> Result:
    stmt = (
        select(Result)
        .join(Student, Result.student_id == Student.id)
        .where(Result.id == result_id, Student.teacher_id == teacher.id)
    )
    result = (await db.execute(stmt)).scalar_one_or_none()
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    return result


def _ensure_editable(result: Result) -> None:
    if result.status == ResultStatus.APPROVED:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Matokeo yaliyoidhinishwa hayawezi kubadilishwa",
        )


# ---------- Profile ya mwalimu ----------
@router.get("/me", response_model=TeacherRead)
async def get_me(teacher: Teacher = Depends(get_current_teacher)):
    return teacher


@router.patch("/me", response_model=TeacherRead)
async def update_me(
    data: TeacherUpdate,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    for field, value in data.model_dump(exclude_unset=True).items():
        if value is None and field in ("full_name", "phone"):
            continue
        setattr(teacher, field, value)
    await db.flush()
    record_activity(
        db,
        teacher.user_id,
        "teacher.profile_updated",
        "teacher",
        teacher.id,
        {"fields": sorted(data.model_dump(exclude_unset=True))},
    )
    await db.refresh(teacher)
    return teacher


# ---------- Wanafunzi ----------
@router.get("/students/{student_id}", response_model=StudentRead)
async def get_student(
    student_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    return await _owned_student(db, teacher, student_id)


@router.get("/students/{student_id}/profile", response_model=StudentProfile)
async def get_student_profile(
    student_id: int,
    term: int | None = Query(default=None, ge=1, le=3),
    year: int | None = Query(default=None, ge=2000, le=2100),
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    """Profile nzima: taarifa za mwanafunzi + matokeo yote (draft na yaliyotumwa) + muhtasari."""
    student = await _owned_student(db, teacher, student_id)
    return await build_student_profile(db, student, term=term, year=year)

@router.patch("/students/{student_id}", response_model=StudentRead)
async def update_student(
    student_id: int,
    data: StudentUpdate,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    student = await _owned_student(db, teacher, student_id)
    changes = data.model_dump(exclude_unset=True)
    class_id = changes.get("class_id")
    class_name = changes.get("class_name")
    if class_id is not None or class_name is not None:
        if class_id is not None:
            school_class = await db.get(SchoolClass, class_id)
        else:
            school_class = await db.scalar(
                select(SchoolClass).where(SchoolClass.name == class_name)
            )
        if school_class is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Darasa halijapatikana")
        assigned = await db.scalar(
            select(TeacherAssignment).where(
                TeacherAssignment.teacher_id == teacher.id,
                TeacherAssignment.class_id == school_class.id,
            )
        )
        if assigned is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Darasa hili halijapangiwa kwako")
        student.class_id = school_class.id
        student.class_name = school_class.name
        changes.pop("class_id", None)
        changes.pop("class_name", None)
    for field, value in changes.items():
        if value is None and field in (
            "admission_no",
            "full_name",
            "gender",
            "class_id",
            "class_name",
        ):
            continue
        setattr(student, field, value)
    try:
        await db.flush()
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Namba ya usajili tayari ipo",
        ) from None
    record_activity(
        db,
        teacher.user_id,
        "student.updated",
        "student",
        student.id,
        {"fields": sorted(data.model_dump(exclude_unset=True))},
    )
    await db.refresh(student)
    return student


@router.delete("/students/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_student(
    student_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    student = await _owned_student(db, teacher, student_id)
    submitted = await db.scalar(
        select(func.count(Result.id)).where(
            Result.student_id == student.id
        )
    )
    if submitted:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Mwanafunzi ana matokeo; hayawezi kufutwa",
        )
    await db.execute(delete(Result).where(Result.student_id == student.id))
    await db.delete(student)
    record_activity(
        db,
        teacher.user_id,
        "student.deleted",
        "student",
        student.id,
    )


@router.patch("/results/{result_id}", response_model=ResultRead)
async def update_result(
    result_id: int,
    data: ResultUpdate,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    result = await _owned_result(db, teacher, result_id)
    _ensure_editable(result)
    previous_status = result.status
    previous_marks = result.marks
    changes = data.model_dump(exclude_unset=True)
    if changes.get("marks") is not None:
        result.marks = changes["marks"]
        result.grade = compute_grade(result.marks)
    if "remarks" in changes:
        result.remarks = changes["remarks"]
    if previous_status == ResultStatus.DRAFT:
        result.status = ResultStatus.SUBMITTED
        result.submitted_at = datetime.now()
    elif previous_status == ResultStatus.REJECTED:
        result.status = ResultStatus.SUBMITTED
        result.resubmitted_at = datetime.now()
        result.reject_reason = None
    result.status_changed_by = teacher.user_id
    result.status_changed_at = datetime.now()
    db.add(ResultAudit(
        result_id=result.id,
        user_id=teacher.user_id,
        from_status=previous_status,
        to_status=result.status,
        marks_before=previous_marks if "marks" in changes else None,
        marks_after=result.marks if "marks" in changes else None,
    ))
    await db.flush()
    await db.refresh(result)
    return result
