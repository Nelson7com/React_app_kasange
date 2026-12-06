import csv
import io
from collections.abc import Iterable
from datetime import datetime
from typing import Literal

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    Query,
    Response,
    UploadFile,
    status,
)
from fastapi.security import OAuth2PasswordRequestForm
from pydantic import (
    BaseModel,
    EmailStr,
    Field,
    ValidationError as PydanticValidationError,
    field_validator,
)
from sqlalchemy import case, delete, func, or_, select, update as sql_update
from sqlalchemy.sql import Select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.exc import IntegrityError

from activity_audit import record_activity
from database import get_db
from deps import (
    get_current_admin,
    get_current_portal_user,
    get_current_teacher,
    get_current_user,
)
from grade import compute_grade
from login_limiter import (
    check_login_limit,
    clear_login_failures,
    record_login_failure,
)
from models import (
    ActivityAudit,
    Result,
    ResultAudit,
    ResultStatus,
    Role,
    SchoolClass,
    Student,
    Subject,
    Teacher,
    TeacherAssignment,
    User,
)
from security import (
    create_access_token,
    hash_password,
    verify_password,
)
from token_sessions import issue_refresh_token

router = APIRouter(tags=["Portal Compatibility"])
MAX_PAGE_SIZE = 500
MAX_CSV_BYTES = 1_000_000
MAX_CSV_ROWS = 500
MAX_EXPORT_PAGE_SIZE = 10_000
ResultStatusFilter = Literal["draft", "submitted", "approved", "rejected"]


async def _execute_page(
    db: AsyncSession,
    statement: Select,
    response: Response,
    skip: int,
    limit: int | None,
):
    count_statement = select(func.count()).select_from(
        statement.order_by(None).subquery()
    )
    total = await db.scalar(count_statement)
    response.headers["X-Total-Count"] = str(total or 0)

    statement = statement.offset(skip)
    if limit is not None:
        statement = statement.limit(limit)
    return await db.execute(statement)


def _result_statement(
    *,
    teacher_id: int | None = None,
    class_id: int | None = None,
    subject_id: int | None = None,
    term: str | None = None,
    exam_type: str | None = None,
    year: int | None = None,
    result_status: str | None = None,
    q: str | None = None,
) -> Select:
    statement = (
        select(Result, Student, Teacher, Subject)
        .join(Student, Result.student_id == Student.id)
        .join(Teacher, Student.teacher_id == Teacher.id)
        .outerjoin(Subject, Result.subject_id == Subject.id)
    )
    if teacher_id is not None:
        statement = statement.where(Student.teacher_id == teacher_id)
    if class_id is not None:
        statement = statement.where(Student.class_id == class_id)
    if subject_id is not None:
        statement = statement.where(Result.subject_id == subject_id)
    if term is not None:
        statement = statement.where(Result.term == term.strip())
    if exam_type is not None:
        statement = statement.where(Result.exam_type == exam_type.strip())
    if year is not None:
        statement = statement.where(Result.year == year)
    if result_status is not None:
        statement = statement.where(Result.status == result_status)
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        statement = statement.where(
            or_(
                Student.full_name.ilike(pattern),
                Student.admission_no.ilike(pattern),
                Teacher.full_name.ilike(pattern),
                func.coalesce(Subject.name, Result.subject).ilike(pattern),
            )
        )
    return statement


def _read_csv_records(
    content: bytes,
    required_headers: tuple[str, ...],
) -> list[tuple[int, dict[str, str]]]:
    if len(content) > MAX_CSV_BYTES:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            f"Faili ya CSV imezidi kikomo cha {MAX_CSV_BYTES} bytes",
        )
    try:
        text = content.decode("utf-8-sig")
    except UnicodeDecodeError as error:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Faili la CSV lazima litumie UTF-8",
        ) from error

    try:
        reader = csv.reader(io.StringIO(text, newline=""), strict=True)
        headers = next(reader, None)
        if headers is None:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                "Faili la CSV halina vichwa vya safu",
            )
        headers = [header.strip() for header in headers]
        if len(set(headers)) != len(headers) or set(headers) != set(required_headers):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_ENTITY,
                {
                    "message": "Vichwa vya CSV havilingani na muundo unaohitajika",
                    "required_headers": list(required_headers),
                },
            )

        records = []
        for values in reader:
            row_number = reader.line_num
            if not values or all(not value.strip() for value in values):
                continue
            if len(records) >= MAX_CSV_ROWS:
                raise HTTPException(
                    status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                    f"CSV imezidi kikomo cha safu {MAX_CSV_ROWS}",
                )
            if len(values) != len(headers):
                raise HTTPException(
                    status.HTTP_422_UNPROCESSABLE_ENTITY,
                    {
                        "message": "Muundo wa CSV si sahihi",
                        "errors": [
                            {
                                "row": row_number,
                                "errors": ["Idadi ya thamani haitoshi au imezidi"],
                            }
                        ],
                    },
                )
            records.append((row_number, dict(zip(headers, values))))
    except csv.Error as error:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "Muundo wa CSV si sahihi",
        ) from error

    if not records:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            "CSV lazima iwe na angalau mwanafunzi mmoja",
        )
    return records


def _csv_cell(value: object) -> str | int | float:
    if value is None or isinstance(value, (int, float)):
        return value if value is not None else ""
    text = str(value)
    if text.lstrip(" \t\r\n").startswith(("=", "+", "-", "@")):
        return f"'{text}"
    return text


def _result_csv(
    rows: Iterable[tuple[Result, Student, Teacher, Subject | None]],
) -> str:
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(
        [
            "result_id",
            "student_id",
            "full_name",
            "reg_number",
            "class_name",
            "subject",
            "term",
            "exam_type",
            "year",
            "marks",
            "grade",
            "status",
            "reject_reason",
            "teacher_name",
        ]
    )
    for result, student, teacher, subject in rows:
        writer.writerow(
            [
                _csv_cell(result.id),
                _csv_cell(student.id),
                _csv_cell(student.full_name),
                _csv_cell(student.admission_no),
                _csv_cell(student.class_name),
                _csv_cell(subject.name if subject else result.subject),
                _csv_cell(result.term),
                _csv_cell(result.exam_type),
                _csv_cell(result.year),
                _csv_cell(result.marks),
                _csv_cell(result.grade),
                _csv_cell(result.status),
                _csv_cell(result.reject_reason),
                _csv_cell(teacher.full_name),
            ]
        )
    return f"\ufeff{output.getvalue()}"


async def _export_result_page(
    db: AsyncSession,
    statement: Select,
    response: Response,
    skip: int,
    limit: int,
    filename: str,
) -> Response:
    rows = (await _execute_page(db, statement, response, skip, limit)).all()
    return Response(
        content=_result_csv(rows),
        media_type="text/csv",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Total-Count": response.headers["X-Total-Count"],
        },
    )


class StudentInput(BaseModel):
    full_name: str = Field(min_length=2, max_length=100)
    reg_number: str = Field(min_length=1, max_length=30)
    class_id: int
    gender: Literal["M", "F"]

    @field_validator("full_name")
    @classmethod
    def strip_full_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Jina kamili la mwanafunzi lazima liwe na herufi angalau mbili")
        return value

    @field_validator("reg_number")
    @classmethod
    def strip_reg_number(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Namba ya usajili haiwezi kuwa tupu")
        return value


class StudentEditInput(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=100)
    reg_number: str | None = Field(default=None, min_length=1, max_length=30)
    class_id: int | None = None
    gender: Literal["M", "F"] | None = None

    @field_validator("full_name")
    @classmethod
    def strip_edit_full_name(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Jina kamili la mwanafunzi lazima liwe na herufi angalau mbili")
        return value

    @field_validator("reg_number")
    @classmethod
    def strip_edit_reg_number(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        if not value:
            raise ValueError("Namba ya usajili haiwezi kuwa tupu")
        return value


class ResultItem(BaseModel):
    student_id: int
    marks: float = Field(ge=0, le=100)


class ResultsInput(BaseModel):
    class_id: int
    subject_id: int
    term: str = Field(min_length=1, max_length=20)
    exam_type: str = Field(default="Midterm", min_length=1, max_length=30)
    year: int = Field(default_factory=lambda: datetime.now().year, ge=2000, le=2100)
    items: list[ResultItem] = Field(min_length=1)

    @field_validator("term", "exam_type")
    @classmethod
    def strip_result_label(cls, value: str) -> str:
        value = value.strip()
        if not value:
            raise ValueError("Muhula na aina ya mtihani haviwezi kuwa tupu")
        return value

    @field_validator("items")
    @classmethod
    def reject_duplicate_students(cls, items: list[ResultItem]) -> list[ResultItem]:
        student_ids = [item.student_id for item in items]
        if len(student_ids) != len(set(student_ids)):
            raise ValueError("Mwanafunzi hawezi kurudiwa kwenye orodha ya matokeo")
        return items


class TeacherInput(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)
    class_ids: list[int] = Field(min_length=1)
    subject_ids: list[int] = Field(min_length=1)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Jina la mwalimu lazima liwe na herufi angalau mbili")
        return value

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password haiwezi kuzidi bytes 72")
        if not any(character.isupper() for character in value):
            raise ValueError("Password lazima iwe na herufi kubwa")
        if not any(character.isdigit() for character in value):
            raise ValueError("Password lazima iwe na namba")
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password haiwezi kuzidi bytes 72")
        return value


class RejectInput(BaseModel):
    reason: str = Field(default="Hakuna sababu iliyotolewa", max_length=255)


class SchoolClassInput(BaseModel):
    name: str = Field(min_length=2, max_length=50)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Jina la darasa lazima liwe na herufi angalau mbili")
        return value


class SubjectInput(BaseModel):
    name: str = Field(min_length=2, max_length=100)

    @field_validator("name")
    @classmethod
    def strip_name(cls, value: str) -> str:
        value = value.strip()
        if len(value) < 2:
            raise ValueError("Jina la somo lazima liwe na herufi angalau mbili")
        return value


async def _class(db: AsyncSession, class_id: int) -> SchoolClass:
    obj = await db.get(SchoolClass, class_id)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Darasa halijapatikana")
    return obj


async def _subject(db: AsyncSession, subject_id: int) -> Subject:
    obj = await db.get(Subject, subject_id)
    if obj is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Somo halijapatikana")
    return obj


def _student_view(student: Student) -> dict:
    return {
        "id": student.id,
        "full_name": student.full_name,
        "reg_number": student.admission_no,
        "class_id": student.class_id,
        "class_name": student.class_name,
        "gender": student.gender,
        "created_by": student.teacher_id,
        "teacher_name": student.teacher.full_name,
    }


def _result_view(
    result: Result,
    student: Student,
    teacher: Teacher,
    subject: Subject | None,
) -> dict:
    return {
        "id": result.id,
        "student_id": result.student_id,
        "student_name": student.full_name,
        "reg_number": student.admission_no,
        "class_name": student.class_name,
        "subject_id": result.subject_id,
        "subject": subject.name if subject else result.subject,
        "term": result.term,
        "exam_type": result.exam_type,
        "year": result.year,
        "marks": result.marks,
        "grade": result.grade,
        "status": result.status,
        "reject_reason": result.reject_reason,
        "resubmitted_at": result.resubmitted_at,
        "status_changed_at": result.status_changed_at,
        "teacher_name": teacher.full_name,
    }


@router.post("/login")
@router.post("/auth/login")
async def login_alias(
    form: OAuth2PasswordRequestForm = Depends(),
    db: AsyncSession = Depends(get_db),
):
    email = form.username.strip().lower()
    await check_login_limit(email)
    user = await db.scalar(select(User).where(User.email == email))
    if user is None or not user.is_active or not verify_password(form.password, user.hashed_password):
        await record_login_failure(email)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email au password si sahihi")
    await clear_login_failures(email)
    name = "Administrator"
    if user.role == Role.TEACHER:
        teacher = await db.scalar(select(Teacher).where(Teacher.user_id == user.id))
        name = teacher.full_name if teacher else user.email
    refresh_token, session_id = await issue_refresh_token(db, user)
    return {
        "access_token": create_access_token(
            user.id,
            user.role,
            user.token_version,
            session_id=session_id,
        ),
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "role": user.role,
        "name": name,
        "must_change_password": user.must_change_password,
    }


@router.get("/classes")
async def get_classes(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_portal_user)):
    rows = (await db.execute(select(SchoolClass).order_by(SchoolClass.name))).scalars().all()
    return [{"id": row.id, "name": row.name} for row in rows]


@router.get("/subjects")
async def get_subjects(db: AsyncSession = Depends(get_db), user: User = Depends(get_current_portal_user)):
    rows = (await db.execute(select(Subject).order_by(Subject.name))).scalars().all()
    return [{"id": row.id, "name": row.name} for row in rows]


@router.get("/public/academics")
async def public_academics(db: AsyncSession = Depends(get_db)):
    teachers = await db.scalar(select(func.count(Teacher.id)))
    students = await db.scalar(select(func.count(Student.id)))
    classes = await db.scalar(select(func.count(SchoolClass.id)))
    subjects = (await db.execute(select(Subject).order_by(Subject.name))).scalars().all()
    return {
        "teachers": teachers or 0,
        "students": students or 0,
        "classes": classes or 0,
        "subjects": [subject.name for subject in subjects],
    }


@router.post("/admin/classes", status_code=status.HTTP_201_CREATED)
async def create_class(
    data: SchoolClassInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    school_class = SchoolClass(name=data.name)
    db.add(school_class)
    try:
        await db.flush()
    except IntegrityError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "Darasa lenye jina hilo tayari lipo") from error
    await db.refresh(school_class)
    record_activity(db, admin.id, "class.created", "class", school_class.id)
    return {"id": school_class.id, "name": school_class.name}


@router.patch("/admin/classes/{class_id}")
async def update_class(
    class_id: int,
    data: SchoolClassInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    school_class = await _class(db, class_id)
    school_class.name = data.name
    try:
        await db.flush()
        await db.execute(
            sql_update(Student)
            .where(Student.class_id == class_id)
            .values(class_name=data.name)
        )
    except IntegrityError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "Darasa lenye jina hilo tayari lipo") from error
    record_activity(
        db,
        admin.id,
        "class.updated",
        "class",
        school_class.id,
        {"fields": ["name"]},
    )
    return {"id": school_class.id, "name": school_class.name}


@router.delete("/admin/classes/{class_id}")
async def delete_class(
    class_id: int,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    school_class = await _class(db, class_id)
    used_by_students = await db.scalar(select(func.count(Student.id)).where(Student.class_id == class_id))
    used_by_teachers = await db.scalar(
        select(func.count(TeacherAssignment.id)).where(TeacherAssignment.class_id == class_id)
    )
    if used_by_students or used_by_teachers:
        raise HTTPException(status.HTTP_409_CONFLICT, "Darasa linatumika na mwanafunzi au mwalimu")
    await db.delete(school_class)
    await db.flush()
    record_activity(db, admin.id, "class.deleted", "class", class_id)
    return {"ok": True}


@router.post("/admin/subjects", status_code=status.HTTP_201_CREATED)
async def create_subject(
    data: SubjectInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    subject = Subject(name=data.name)
    db.add(subject)
    try:
        await db.flush()
    except IntegrityError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "Somo lenye jina hilo tayari lipo") from error
    await db.refresh(subject)
    record_activity(db, admin.id, "subject.created", "subject", subject.id)
    return {"id": subject.id, "name": subject.name}


@router.patch("/admin/subjects/{subject_id}")
async def update_subject(
    subject_id: int,
    data: SubjectInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    subject = await db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Somo halijapatikana")
    subject.name = data.name
    try:
        await db.flush()
        await db.execute(
            sql_update(Result)
            .where(Result.subject_id == subject_id)
            .values(subject=data.name)
        )
    except IntegrityError as error:
        raise HTTPException(status.HTTP_409_CONFLICT, "Somo lenye jina hilo tayari lipo") from error
    record_activity(
        db,
        admin.id,
        "subject.updated",
        "subject",
        subject.id,
        {"fields": ["name"]},
    )
    return {"id": subject.id, "name": subject.name}


@router.delete("/admin/subjects/{subject_id}")
async def delete_subject(
    subject_id: int,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    subject = await db.get(Subject, subject_id)
    if subject is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Somo halijapatikana")
    used_by_results = await db.scalar(select(func.count(Result.id)).where(Result.subject_id == subject_id))
    used_by_teachers = await db.scalar(
        select(func.count(TeacherAssignment.id)).where(TeacherAssignment.subject_id == subject_id)
    )
    if used_by_results or used_by_teachers:
        raise HTTPException(status.HTTP_409_CONFLICT, "Somo linatumika na matokeo au limepangiwa mwalimu")
    await db.delete(subject)
    await db.flush()
    record_activity(db, admin.id, "subject.deleted", "subject", subject_id)
    return {"ok": True}


@router.get("/teacher/assignments")
async def teacher_assignments(
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    rows = (await db.execute(select(TeacherAssignment).where(TeacherAssignment.teacher_id == teacher.id))).scalars().all()
    class_ids = [row.class_id for row in rows if row.class_id is not None]
    subject_ids = [row.subject_id for row in rows if row.subject_id is not None]
    classes = (await db.execute(select(SchoolClass).where(SchoolClass.id.in_(class_ids)).order_by(SchoolClass.name))).scalars().all()
    subjects = (await db.execute(select(Subject).where(Subject.id.in_(subject_ids)).order_by(Subject.name))).scalars().all()
    return {
        "classes": [{"id": row.id, "name": row.name} for row in classes],
        "subjects": [{"id": row.id, "name": row.name} for row in subjects],
    }


@router.get("/teacher/stats")
async def teacher_stats(teacher: Teacher = Depends(get_current_teacher), db: AsyncSession = Depends(get_db)):
    student_count = await db.scalar(select(func.count(Student.id)).where(Student.teacher_id == teacher.id))
    result_counts = (
        await db.execute(
            select(
                func.count(Result.id),
                func.sum(case((Result.status == ResultStatus.SUBMITTED, 1), else_=0)),
                func.sum(case((Result.status == ResultStatus.APPROVED, 1), else_=0)),
                func.sum(case((Result.status == ResultStatus.REJECTED, 1), else_=0)),
            )
            .join(Student, Result.student_id == Student.id)
            .where(Student.teacher_id == teacher.id)
        )
    ).one()
    return {
        "students": student_count or 0,
        "results": result_counts[0] or 0,
        "pending": result_counts[1] or 0,
        "approved": result_counts[2] or 0,
        "rejected": result_counts[3] or 0,
    }


@router.get("/teacher/students")
async def teacher_students(
    response: Response,
    class_id: int | None = Query(default=None, ge=1),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Student).where(Student.teacher_id == teacher.id)
    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Student.full_name.ilike(pattern), Student.admission_no.ilike(pattern))
        )
    rows = (
        await _execute_page(
            db,
            stmt.order_by(Student.full_name, Student.id),
            response,
            skip,
            limit,
        )
    ).scalars().all()
    return [_student_view(row) for row in rows]


@router.get("/admin/activity-audit")
async def admin_activity_audit(
    response: Response,
    actor_id: int | None = Query(default=None, ge=1),
    action: str | None = Query(default=None, min_length=1, max_length=100),
    entity_type: str | None = Query(default=None, min_length=1, max_length=50),
    entity_id: int | None = Query(default=None, ge=1),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=MAX_PAGE_SIZE),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    statement = (
        select(ActivityAudit, User.email)
        .join(User, ActivityAudit.actor_id == User.id)
    )
    if actor_id is not None:
        statement = statement.where(ActivityAudit.actor_id == actor_id)
    if action is not None:
        statement = statement.where(ActivityAudit.action == action)
    if entity_type is not None:
        statement = statement.where(ActivityAudit.entity_type == entity_type)
    if entity_id is not None:
        statement = statement.where(ActivityAudit.entity_id == entity_id)
    rows = (
        await _execute_page(
            db,
            statement.order_by(ActivityAudit.created_at.desc(), ActivityAudit.id.desc()),
            response,
            skip,
            limit,
        )
    ).all()
    return [
        {
            "id": entry.id,
            "actor_id": entry.actor_id,
            "actor_email": email,
            "action": entry.action,
            "entity_type": entry.entity_type,
            "entity_id": entry.entity_id,
            "details": entry.details,
            "created_at": entry.created_at,
        }
        for entry, email in rows
    ]


@router.post("/teacher/students/import")
async def teacher_import_students(
    file: UploadFile = File(...),
    dry_run: bool = Query(default=False),
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    try:
        content = await file.read(MAX_CSV_BYTES + 1)
    finally:
        await file.close()
    records = _read_csv_records(
        content,
        ("full_name", "reg_number", "class_id", "gender"),
    )

    errors: dict[int, list[str]] = {}
    parsed_students: list[tuple[int, StudentInput]] = []
    seen_reg_numbers: set[str] = set()
    for row_number, values in records:
        try:
            student_data = StudentInput.model_validate(values)
        except PydanticValidationError as error:
            errors[row_number] = [
                f"{'.'.join(str(part) for part in issue['loc'])}: {issue['msg']}"
                for issue in error.errors()
            ]
            continue
        if student_data.reg_number in seen_reg_numbers:
            errors.setdefault(row_number, []).append(
                "Namba ya usajili imerudiwa ndani ya CSV"
            )
        seen_reg_numbers.add(student_data.reg_number)
        parsed_students.append((row_number, student_data))

    class_ids = {student.class_id for _, student in parsed_students}
    class_names: dict[int, str] = {}
    assigned_class_ids: set[int | None] = set()
    if class_ids:
        class_rows = (
            await db.execute(
                select(SchoolClass.id, SchoolClass.name).where(
                    SchoolClass.id.in_(class_ids)
                )
            )
        ).all()
        class_names = {class_id: name for class_id, name in class_rows}
        assigned_class_ids = set(
            (
                await db.scalars(
                    select(TeacherAssignment.class_id).where(
                        TeacherAssignment.teacher_id == teacher.id,
                        TeacherAssignment.class_id.in_(class_ids),
                    )
                )
            ).all()
        )
    for row_number, student_data in parsed_students:
        if student_data.class_id not in class_names:
            errors.setdefault(row_number, []).append("Darasa halijapatikana")
        elif student_data.class_id not in assigned_class_ids:
            errors.setdefault(row_number, []).append(
                "Darasa hili halijapangiwa kwa mwalimu"
            )

    reg_numbers = [student.reg_number for _, student in parsed_students]
    existing_reg_numbers: set[str] = set()
    for start in range(0, len(reg_numbers), 500):
        existing_reg_numbers.update(
            (
                await db.scalars(
                    select(Student.admission_no).where(
                        Student.admission_no.in_(reg_numbers[start : start + 500])
                    )
                )
            ).all()
        )
    for row_number, student_data in parsed_students:
        if student_data.reg_number in existing_reg_numbers:
            errors.setdefault(row_number, []).append(
                "Namba ya usajili tayari ipo"
            )

    if errors:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_ENTITY,
            {
                "message": "CSV haijaingizwa; rekebisha makosa yote kisha ujaribu tena",
                "errors": [
                    {"row": row_number, "errors": row_errors}
                    for row_number, row_errors in sorted(errors.items())
                ],
            },
        )
    if dry_run:
        return {
            "valid_rows": len(parsed_students),
            "imported": 0,
            "dry_run": True,
        }

    students = [
        Student(
            teacher_id=teacher.id,
            class_id=student_data.class_id,
            admission_no=student_data.reg_number,
            full_name=student_data.full_name,
            gender=student_data.gender,
            class_name=class_names[student_data.class_id],
        )
        for _, student_data in parsed_students
    ]
    db.add_all(students)
    try:
        await db.flush()
    except IntegrityError as error:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Namba ya usajili imetumika wakati wa kuingiza CSV; hakuna rekodi iliyohifadhiwa",
        ) from error
    record_activity(
        db,
        teacher.user_id,
        "student.csv_imported",
        "student",
        None,
        {"count": len(students)},
    )
    return {
        "valid_rows": len(students),
        "imported": len(students),
        "dry_run": False,
    }


@router.post("/teacher/students")
async def teacher_create_student(
    data: StudentInput,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    school_class = await _class(db, data.class_id)
    assigned = await db.scalar(
        select(TeacherAssignment).where(
            TeacherAssignment.teacher_id == teacher.id,
            TeacherAssignment.class_id == data.class_id,
        )
    )
    if assigned is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Darasa hili halijapangiwa kwako")
    existing = await db.scalar(select(Student).where(Student.admission_no == data.reg_number.strip()))
    if existing is not None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Namba ya usajili tayari ipo")
    student = Student(
        teacher_id=teacher.id,
        class_id=data.class_id,
        admission_no=data.reg_number.strip(),
        full_name=data.full_name.strip(),
        gender=data.gender,
        class_name=school_class.name,
    )
    db.add(student)
    try:
        await db.flush()
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Namba ya usajili tayari ipo",
        ) from None
    await db.refresh(student)
    record_activity(
        db,
        teacher.user_id,
        "student.created",
        "student",
        student.id,
        {"class_id": student.class_id},
    )
    return {"ok": True}


@router.patch("/teacher/students/{student_id}")
async def teacher_update_student(
    student_id: int,
    data: StudentEditInput,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    student = await db.get(Student, student_id)
    if student is None or student.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwanafunzi hajapatikana")
    if data.full_name is not None:
        student.full_name = data.full_name.strip()
    if data.gender is not None:
        student.gender = data.gender
    if data.reg_number is not None:
        registration = data.reg_number.strip()
        existing = await db.scalar(
            select(Student).where(
                Student.admission_no == registration,
                Student.id != student.id,
            )
        )
        if existing is not None:
            raise HTTPException(status.HTTP_409_CONFLICT, "Namba ya usajili tayari ipo")
        student.admission_no = registration
    if data.class_id is not None:
        school_class = await _class(db, data.class_id)
        assigned = await db.scalar(
            select(TeacherAssignment).where(
                TeacherAssignment.teacher_id == teacher.id,
                TeacherAssignment.class_id == data.class_id,
            )
        )
        if assigned is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Darasa hili halijapangiwa kwako")
        student.class_id = data.class_id
        student.class_name = school_class.name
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
    return {"ok": True}


@router.delete("/teacher/students/{student_id}", status_code=status.HTTP_204_NO_CONTENT)
async def teacher_delete_student(
    student_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    student = await db.get(Student, student_id)
    if student is None or student.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwanafunzi hajapatikana")
    if await db.scalar(select(Result.id).where(Result.student_id == student.id).limit(1)):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Mwanafunzi ana matokeo; yafute kwanza kabla ya kufuta mwanafunzi",
        )
    await db.delete(student)
    record_activity(
        db,
        teacher.user_id,
        "student.deleted",
        "student",
        student.id,
    )


@router.get("/teacher/results")
async def teacher_results(
    response: Response,
    class_id: int | None = Query(default=None, ge=1),
    subject_id: int | None = Query(default=None, ge=1),
    term: str | None = Query(default=None, min_length=1, max_length=20),
    exam_type: str | None = Query(default=None, min_length=1, max_length=30),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status_filter: ResultStatusFilter | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    stmt = _result_statement(
        teacher_id=teacher.id,
        class_id=class_id,
        subject_id=subject_id,
        term=term,
        exam_type=exam_type,
        year=year,
        result_status=status_filter,
        q=q,
    ).order_by(Result.id.desc())
    rows = (
        await _execute_page(db, stmt, response, skip, limit)
    ).all()
    return [
        _result_view(result, student, result_teacher, subject)
        for result, student, result_teacher, subject in rows
    ]


@router.get("/teacher/results/export.csv")
async def teacher_export_results(
    response: Response,
    class_id: int | None = Query(default=None, ge=1),
    subject_id: int | None = Query(default=None, ge=1),
    term: str | None = Query(default=None, min_length=1, max_length=20),
    exam_type: str | None = Query(default=None, min_length=1, max_length=30),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status_filter: ResultStatusFilter | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=5000, ge=1, le=MAX_EXPORT_PAGE_SIZE),
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    statement = _result_statement(
        teacher_id=teacher.id,
        class_id=class_id,
        subject_id=subject_id,
        term=term,
        exam_type=exam_type,
        year=year,
        result_status=status_filter,
        q=q,
    ).order_by(Result.id.desc())
    return await _export_result_page(
        db,
        statement,
        response,
        skip,
        limit,
        "teacher_results.csv",
    )


@router.post("/teacher/results")
async def create_results(
    data: ResultsInput,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    school_class = await _class(db, data.class_id)
    class_assignment = await db.scalar(
        select(TeacherAssignment).where(
            TeacherAssignment.teacher_id == teacher.id,
            TeacherAssignment.class_id == data.class_id,
        )
    )
    if class_assignment is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Darasa hili halijapangiwa kwako")
    school_subject = await _subject(db, data.subject_id)
    assigned = await db.scalar(
        select(TeacherAssignment).where(
            TeacherAssignment.teacher_id == teacher.id,
            TeacherAssignment.subject_id == data.subject_id,
        )
    )
    if assigned is None:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Somo hili halijapangiwa kwako")
    item_ids = [item.student_id for item in data.items]
    if len(item_ids) != len(set(item_ids)):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Orodha ina mwanafunzi aliyejirudia",
        )
    new_results = []
    for item in data.items:
        student = await db.get(Student, item.student_id)
        if student is None or student.teacher_id != teacher.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwanafunzi huyu si wako")
        if student.class_id != data.class_id:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Mwanafunzi {student.full_name} hayumo kwenye darasa lililochaguliwa",
            )
        existing = await db.scalar(
            select(Result).where(
                Result.student_id == item.student_id,
                Result.subject_id == data.subject_id,
                Result.term == data.term,
                Result.exam_type == data.exam_type,
                Result.year == data.year,
            )
        )
        if existing:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                f"Matokeo ya {student.full_name} tayari yapo kwa somo, muhula na mtihani haya",
            )
        result = Result(
            student_id=item.student_id,
            subject=school_subject.name,
            subject_id=data.subject_id,
            term=data.term,
            exam_type=data.exam_type,
            year=data.year,
            marks=item.marks,
            grade=compute_grade(item.marks),
            status=ResultStatus.SUBMITTED,
            submitted_at=datetime.now(),
            status_changed_by=teacher.user_id,
            status_changed_at=datetime.now(),
        )
        db.add(result)
        new_results.append(result)
    try:
        await db.flush()
    except IntegrityError:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Matokeo ya mwanafunzi tayari yapo kwa somo, muhula na mtihani haya",
        ) from None
    db.add_all(
        ResultAudit(
            result_id=result.id,
            user_id=teacher.user_id,
            from_status=None,
            to_status=ResultStatus.SUBMITTED,
            marks_after=result.marks,
        )
        for result in new_results
    )
    await db.flush()
    return {"ok": True}


class MarksInput(BaseModel):
    marks: float = Field(ge=0, le=100)


@router.put("/teacher/results/{result_id}")
async def update_result(
    result_id: int,
    data: MarksInput,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    result = await db.get(Result, result_id)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    student = await db.get(Student, result.student_id)
    if student.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    if result.status == ResultStatus.APPROVED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Matokeo yamefungwa na admin")
    previous_status = result.status
    previous_marks = result.marks
    result.marks = data.marks
    result.grade = compute_grade(data.marks)
    result.status = ResultStatus.SUBMITTED
    result.reject_reason = None
    if previous_status == ResultStatus.DRAFT:
        result.submitted_at = datetime.now()
    elif previous_status == ResultStatus.REJECTED:
        result.resubmitted_at = datetime.now()
    result.status_changed_by = teacher.user_id
    result.status_changed_at = datetime.now()
    db.add(ResultAudit(
        result_id=result.id,
        user_id=teacher.user_id,
        from_status=previous_status,
        to_status=ResultStatus.SUBMITTED,
        marks_before=previous_marks,
        marks_after=result.marks,
    ))
    await db.flush()
    return {"ok": True}


@router.delete("/teacher/results/{result_id}")
async def delete_result(
    result_id: int,
    teacher: Teacher = Depends(get_current_teacher),
    db: AsyncSession = Depends(get_db),
):
    result = await db.get(Result, result_id)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    student = await db.get(Student, result.student_id)
    if student.teacher_id != teacher.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    if result.status == ResultStatus.APPROVED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Matokeo yamefungwa na admin")
    has_audit_history = await db.scalar(
        select(ResultAudit.id).where(ResultAudit.result_id == result.id).limit(1)
    )
    if has_audit_history is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Matokeo yenye historia hayawezi kufutwa; rekebisha au wasiliana na admin",
        )
    await db.delete(result)
    await db.flush()
    return {"ok": True}


@router.get("/admin/stats")
async def admin_stats(admin: User = Depends(get_current_admin), db: AsyncSession = Depends(get_db)):
    teachers = await db.scalar(select(func.count(Teacher.id)))
    students = await db.scalar(select(func.count(Student.id)))
    results = await db.scalar(select(func.count(Result.id)))
    pending = await db.scalar(select(func.count(Result.id)).where(Result.status == ResultStatus.SUBMITTED))
    return {
        "teachers": teachers or 0,
        "students": students or 0,
        "results": results or 0,
        "pending": pending or 0,
    }


@router.get("/admin/teachers")
async def admin_teachers(
    response: Response,
    q: str | None = Query(default=None, min_length=1, max_length=100),
    active: bool | None = None,
    class_id: int | None = Query(default=None, ge=1),
    subject_id: int | None = Query(default=None, ge=1),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    teacher_stmt = select(Teacher).join(User, Teacher.user_id == User.id)
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        teacher_stmt = teacher_stmt.where(
            or_(Teacher.full_name.ilike(pattern), User.email.ilike(pattern))
        )
    if active is not None:
        teacher_stmt = teacher_stmt.where(User.is_active == active)
    if class_id is not None:
        teacher_stmt = teacher_stmt.where(
            Teacher.id.in_(
                select(TeacherAssignment.teacher_id).where(
                    TeacherAssignment.class_id == class_id
                )
            )
        )
    if subject_id is not None:
        teacher_stmt = teacher_stmt.where(
            Teacher.id.in_(
                select(TeacherAssignment.teacher_id).where(
                    TeacherAssignment.subject_id == subject_id
                )
            )
        )
    teacher_stmt = teacher_stmt.order_by(Teacher.full_name, Teacher.id)
    teachers = (
        await _execute_page(db, teacher_stmt, response, skip, limit)
    ).scalars().all()
    output = {
        teacher.id: {
            "id": teacher.id,
            "name": teacher.full_name,
            "email": teacher.email,
            "active": teacher.is_active,
            "class_ids": [],
            "subject_ids": [],
            "classes": [],
            "subjects": [],
        }
        for teacher in teachers
    }

    if output:
        assignment_rows = (
            await db.execute(
                select(TeacherAssignment, SchoolClass.name, Subject.name)
                .outerjoin(
                    SchoolClass,
                    TeacherAssignment.class_id == SchoolClass.id,
                )
                .outerjoin(
                    Subject,
                    TeacherAssignment.subject_id == Subject.id,
                )
                .where(TeacherAssignment.teacher_id.in_(output))
                .order_by(
                    TeacherAssignment.teacher_id,
                    SchoolClass.name,
                    Subject.name,
                )
            )
        ).all()
        for assignment, class_name, subject_name in assignment_rows:
            teacher_output = output[assignment.teacher_id]
            if assignment.class_id is not None:
                teacher_output["class_ids"].append(assignment.class_id)
                teacher_output["classes"].append(class_name)
            if assignment.subject_id is not None:
                teacher_output["subject_ids"].append(assignment.subject_id)
                teacher_output["subjects"].append(subject_name)

    return list(output.values())


@router.post("/admin/teachers")
async def admin_create_teacher(
    data: TeacherInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    email = data.email.strip().lower()
    if await db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "Email hii tayari imetumika")
    valid_class_ids = set((await db.scalars(
        select(SchoolClass.id).where(SchoolClass.id.in_(set(data.class_ids)))
    )).all())
    valid_subject_ids = set((await db.scalars(
        select(Subject.id).where(Subject.id.in_(set(data.subject_ids)))
    )).all())
    if valid_class_ids != set(data.class_ids) or valid_subject_ids != set(data.subject_ids):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Darasa au somo halijapatikana")
    user = User(
        email=email,
        hashed_password=hash_password(data.password),
        role=Role.TEACHER,
        must_change_password=True,
    )
    teacher = Teacher(
        user=user,
        full_name=data.name.strip(),
        phone="",
        address=None,
        subject=None,
        employee_no=None,
    )
    db.add(teacher)
    await db.flush()
    for class_id in set(data.class_ids):
        db.add(TeacherAssignment(teacher_id=teacher.id, class_id=class_id))
    for subject_id in set(data.subject_ids):
        db.add(TeacherAssignment(teacher_id=teacher.id, subject_id=subject_id))
    await db.flush()
    record_activity(
        db,
        admin.id,
        "teacher.created",
        "teacher",
        teacher.id,
        {
            "class_count": len(set(data.class_ids)),
            "subject_count": len(set(data.subject_ids)),
        },
    )
    return {"ok": True}


class TeacherActiveInput(BaseModel):
    active: bool | None = None
    class_ids: list[int] | None = None
    subject_ids: list[int] | None = None


class PasswordInput(BaseModel):
    password: str = Field(min_length=8, max_length=72)

    @field_validator("password")
    @classmethod
    def validate_password(cls, value: str) -> str:
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password haiwezi kuzidi bytes 72")
        if not any(character.isupper() for character in value):
            raise ValueError("Password lazima iwe na herufi kubwa")
        if not any(character.isdigit() for character in value):
            raise ValueError("Password lazima iwe na namba")
        if len(value.encode("utf-8")) > 72:
            raise ValueError("Password haiwezi kuzidi bytes 72")
        return value


@router.put("/admin/teachers/{teacher_id}")
async def admin_update_teacher(
    teacher_id: int,
    data: TeacherActiveInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    teacher = await db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwalimu hajapatikana")
    if data.active is not None and teacher.user.is_active != data.active:
        teacher.user.is_active = data.active
        teacher.user.token_version += 1
    if data.class_ids is not None:
        valid_class_ids = set((await db.scalars(
            select(SchoolClass.id).where(SchoolClass.id.in_(set(data.class_ids)))
        )).all())
        if valid_class_ids != set(data.class_ids):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Darasa halijapatikana")
        await db.execute(
            delete(TeacherAssignment).where(
                TeacherAssignment.teacher_id == teacher.id,
                TeacherAssignment.class_id.is_not(None),
            )
        )
        for class_id in set(data.class_ids):
            if await db.get(SchoolClass, class_id):
                db.add(TeacherAssignment(teacher_id=teacher.id, class_id=class_id))
    if data.subject_ids is not None:
        valid_subject_ids = set((await db.scalars(
            select(Subject.id).where(Subject.id.in_(set(data.subject_ids)))
        )).all())
        if valid_subject_ids != set(data.subject_ids):
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Somo halijapatikana")
        await db.execute(
            delete(TeacherAssignment).where(
                TeacherAssignment.teacher_id == teacher.id,
                TeacherAssignment.subject_id.is_not(None),
            )
        )
        for subject_id in set(data.subject_ids):
            db.add(TeacherAssignment(teacher_id=teacher.id, subject_id=subject_id))
    if data.active is None and data.class_ids is None and data.subject_ids is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, "Hakuna taarifa ya kubadilisha")
    await db.flush()
    details: dict[str, object] = {}
    if data.active is not None:
        details["active"] = data.active
    if data.class_ids is not None:
        details["class_ids"] = sorted(set(data.class_ids))
    if data.subject_ids is not None:
        details["subject_ids"] = sorted(set(data.subject_ids))
    record_activity(
        db,
        admin.id,
        "teacher.updated",
        "teacher",
        teacher.id,
        details,
    )
    return {"ok": True}


@router.post("/admin/teachers/{teacher_id}/reset-password")
async def admin_reset_password(
    teacher_id: int,
    data: PasswordInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    teacher = await db.get(Teacher, teacher_id)
    if teacher is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Mwalimu hajapatikana")
    teacher.user.hashed_password = hash_password(data.password)
    teacher.user.must_change_password = True
    teacher.user.token_version += 1
    await db.flush()
    record_activity(
        db,
        admin.id,
        "teacher.password_reset",
        "teacher",
        teacher.id,
    )
    return {"ok": True}


@router.get("/admin/students")
async def admin_students(
    response: Response,
    class_id: int | None = Query(default=None, ge=1),
    teacher_id: int | None = Query(default=None, ge=1),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Student).order_by(
        Student.class_name,
        Student.full_name,
        Student.id,
    )
    if class_id is not None:
        stmt = stmt.where(Student.class_id == class_id)
    if teacher_id is not None:
        stmt = stmt.where(Student.teacher_id == teacher_id)
    if q is not None and q.strip():
        pattern = f"%{q.strip()}%"
        stmt = stmt.where(
            or_(Student.full_name.ilike(pattern), Student.admission_no.ilike(pattern))
        )
    rows = (
        await _execute_page(db, stmt, response, skip, limit)
    ).scalars().all()
    return [_student_view(row) for row in rows]


@router.get("/admin/results")
async def admin_results(
    response: Response,
    teacher_id: int | None = Query(default=None, ge=1),
    class_id: int | None = Query(default=None, ge=1),
    subject_id: int | None = Query(default=None, ge=1),
    term: str | None = Query(default=None, min_length=1, max_length=20),
    exam_type: str | None = Query(default=None, min_length=1, max_length=30),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status_filter: ResultStatusFilter | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int | None = Query(default=None, ge=1, le=MAX_PAGE_SIZE),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    stmt = _result_statement(
        teacher_id=teacher_id,
        class_id=class_id,
        subject_id=subject_id,
        term=term,
        exam_type=exam_type,
        year=year,
        result_status=status_filter,
        q=q,
    ).order_by(Result.id.desc())
    rows = (
        await _execute_page(db, stmt, response, skip, limit)
    ).all()
    return [
        _result_view(result, student, result_teacher, subject)
        for result, student, result_teacher, subject in rows
    ]


@router.get("/admin/results/export.csv")
async def admin_export_results(
    response: Response,
    teacher_id: int | None = Query(default=None, ge=1),
    class_id: int | None = Query(default=None, ge=1),
    subject_id: int | None = Query(default=None, ge=1),
    term: str | None = Query(default=None, min_length=1, max_length=20),
    exam_type: str | None = Query(default=None, min_length=1, max_length=30),
    year: int | None = Query(default=None, ge=2000, le=2100),
    status_filter: ResultStatusFilter | None = Query(default=None, alias="status"),
    q: str | None = Query(default=None, min_length=1, max_length=100),
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=5000, ge=1, le=MAX_EXPORT_PAGE_SIZE),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    statement = _result_statement(
        teacher_id=teacher_id,
        class_id=class_id,
        subject_id=subject_id,
        term=term,
        exam_type=exam_type,
        year=year,
        result_status=status_filter,
        q=q,
    ).order_by(Result.id.desc())
    return await _export_result_page(
        db,
        statement,
        response,
        skip,
        limit,
        "admin_results.csv",
    )


@router.get("/admin/results/{result_id}/audit")
async def result_audit(
    result_id: int,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.get(Result, result_id)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    rows = (
        await db.execute(
            select(ResultAudit, User.email)
            .join(User, ResultAudit.user_id == User.id)
            .where(ResultAudit.result_id == result_id)
            .order_by(ResultAudit.created_at.desc(), ResultAudit.id.desc())
        )
    ).all()
    return [
        {
            "id": audit.id,
            "user_id": audit.user_id,
            "actor_email": email,
            "from_status": audit.from_status,
            "to_status": audit.to_status,
            "reason": audit.reason,
            "marks_before": audit.marks_before,
            "marks_after": audit.marks_after,
            "created_at": audit.created_at,
        }
        for audit, email in rows
    ]


@router.post("/admin/results/{result_id}/approve")
async def approve_result(
    result_id: int,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.get(Result, result_id)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    if result.status != ResultStatus.SUBMITTED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Matokeo haya yako nje ya foleni ya idhini")
    previous_status = result.status
    result.status = ResultStatus.APPROVED
    result.reject_reason = None
    result.status_changed_by = admin.id
    result.status_changed_at = datetime.now()
    db.add(ResultAudit(
        result_id=result.id,
        user_id=admin.id,
        from_status=previous_status,
        to_status=ResultStatus.APPROVED,
    ))
    await db.flush()
    return {"ok": True}


@router.post("/admin/results/{result_id}/reject")
async def reject_result(
    result_id: int,
    data: RejectInput,
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await db.get(Result, result_id)
    if result is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Matokeo hayajapatikana")
    if result.status != ResultStatus.SUBMITTED:
        raise HTTPException(status.HTTP_409_CONFLICT, "Matokeo haya yako nje ya foleni ya idhini")
    previous_status = result.status
    result.status = ResultStatus.REJECTED
    result.reject_reason = data.reason.strip() or "Hakuna sababu iliyotolewa"
    result.status_changed_by = admin.id
    result.status_changed_at = datetime.now()
    db.add(ResultAudit(
        result_id=result.id,
        user_id=admin.id,
        from_status=previous_status,
        to_status=ResultStatus.REJECTED,
        reason=result.reject_reason,
    ))
    await db.flush()
    return {"ok": True}

