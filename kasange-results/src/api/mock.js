// Backend ya majaribio (iko kwenye localStorage). Inatumika VITE_MOCK=true tu.
// Njia (routes) zote hapa ndizo FastAPI yako inapaswa kuwa nazo.

const KEY = "kasange_mock_db_v1";

import { gradeOf } from "../utils";

const seed = () => {
  const names = ["Amina Juma", 
    "Baraka Mussa", 
    "Catherine Peter", 
    "Daudi Said", 
    "Esther John", 
    "Faraja Paul"];
  const students = names.map((n, i) => ({
    id: i + 1,
    full_name: n,
    gender: i % 2 === 0 ? "F" : "M",
    reg_number: `KSS/2026/${String(i + 1).padStart(3, "0")}`,
    class_id: i < 3 ? 1 : 2,
    created_by: 2,
  }));
  const results = [
    { id: 1, student_id: 1,
       subject_id: 1, 
       teacher_id: 2, 
       term: "Term 1",
       exam_type: "Midterm", 
       marks: 82,
       status: "approved"
      },
    { 
    id: 2,
    student_id: 2,
    subject_id: 1, 
    teacher_id: 2, 
    term: "Term 1", 
    exam_type: "Midterm", 
    marks: 56, 
    status: "submitted" 
  },
    { 
      id: 3, student_id: 3,
      subject_id: 1,
      teacher_id: 2, 
      term: "Term 1", 
      exam_type: "Midterm", 
      marks: 28, 
      status: "rejected", 
      reject_reason: "Alama inaonekana si sahihi, hakiki tena." 
    },
  ].map((r) => ({ ...r, year: new Date().getFullYear(), grade: gradeOf(r.marks) }));
  return {
    users: [
      { 
        id: 1, name: "Administrator", 
        email: "admin@shule.com", 
        password: "admin123", 
        role: "admin", 
        active: true,
        must_change_password: false
      },
      { 
        id: 2, name: "Mwl. Juma Hassan", 
        email: "mwalimu@shule.com", 
        password: "mwalimu123", 
        role: "teacher", 
        active: true, 
        must_change_password: false,
        class_ids: [1, 2], 
        subject_ids: [1, 2] 
      },
    ],
    classes: [
      { id: 1, name: "Form 1A" 

      }, 
      { 
        id: 2, name: "Form 1B" 
      }, 
      { 
        id: 3, name: "Form 1C" 
      }, 
      { 
        id: 4, name: "Form 1D" 
      },  
      { 
        id: 5, name: "Form 2A" 
      },  
      { 
        id: 6, name: "Form 2B" 
      },  
      { 
        id: 7, name: "Form 2C" 
      },  
      { 
        id: 8, name: "Form 2D" 
      }, 
      { 
        id: 9, name: "Form 2E" 
      }, 
      { 
        id: 10, name: "Form 3A" 
      }, 
      { 
        id: 11, name: "Form 3B" 
      }, 
      { 
        id: 12, name: "Form 3C" 
      }, 
      { 
        id: 13, name: "Form 3D" 
      }, 
      { 
        id: 14, name: "Form 3E" 
      }, 
      { 
        id: 15, name: "Form 4A" 
      },  
      { 
        id: 16, name: "Form 4B" 
      },  
      { 
        id: 17, name: "Form 4C" 
      },  
      { 
        id: 18, name: "Form 4D" 
      } ],
    subjects: [{ 
      id: 1, name: "Mathematics" 
    }, 
    { 
      id: 2, name: "English" 
    }, 
    { 
      id: 3, name: "Kiswahili" 
    }, 
    { 
      id: 4, name: "Biology" 
    }, 
    { 
      id: 5, name: "Computer" 
    }, 
    { 
      id: 6, name: "Historia ya Tanzania" 
    },  
    { 
      id: 7, name: "Physics" 
    }, 
    { 
      id: 8, name: "Chemistry" 
    }, 
    { 
      id: 9, name: "Geography" 
    }, 
    { 
      id: 10, name: "Others" 
    }],
    students,
    results,
  };
};

const save = (db) => localStorage.setItem(KEY, JSON.stringify(db));
const load = () => {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY));
    if (raw) return raw;
  } catch { /* ignore */ }
  const s = seed();
  save(s);
  return s;
};
const nid = (arr) => arr.reduce((m, x) => Math.max(m, x.id), 0) + 1;
const delay = (v) => new Promise((r) => setTimeout(() => r(v), 120));
const fail = (msg) => { throw new Error(msg); };

export async function mockLogin(email, password) {
  const db = load();
  const u = db.users.find((x) => x.email === email.trim().toLowerCase() && x.password === password);
  if (!u) fail("Email au password si sahihi");
  if (!u.active) fail("Akaunti hii imezimwa, wasiliana na admin");
  return delay({
    access_token: `mock-${u.id}`,
    role: u.role,
    name: u.name,
    must_change_password: Boolean(u.must_change_password),
  });
}

export async function mockApi(path, options = {}) {
  const db = load();
  const me = db.users.find((u) => `mock-${u.id}` === localStorage.getItem("token"));
  if (!me) fail("Hujaingia");

  const method = (options.method || "GET").toUpperCase();
  const body = options.body ? JSON.parse(options.body) : {};
  const [p, qs] = path.split("?");
  const q = Object.fromEntries(new URLSearchParams(qs || ""));
  const is = (m, route) => method === m && p === route;
  const match = (m, re) => (method === m ? p.match(re) : null);

  const teacherOnly = () => me.role !== "teacher" && fail("Huna ruhusa");
  const adminOnly = () => me.role !== "admin" && fail("Huna ruhusa");

  const clsName = (id) => db.classes.find((c) => c.id === id)?.name;
  const subName = (id) => db.subjects.find((s) => s.id === id)?.name;
  const studentView = (s) => ({
    ...s,
    class_name: clsName(s.class_id),
    teacher_name: db.users.find((u) => u.id === s.created_by)?.name,
  });
  const resultView = (r) => {
    const s = db.students.find((x) => x.id === r.student_id);
    return {
      ...r,
      student_name: s?.full_name,
      reg_number: s?.reg_number,
      class_name: clsName(s?.class_id),
      subject: subName(r.subject_id),
      teacher_name: db.users.find((u) => u.id === r.teacher_id)?.name,
    };
  };

  let out;

  if (is("POST", "/auth/change-password")) {
    if (me.password !== body.old_password) fail("Password ya zamani si sahihi");
    if (body.new_password === body.old_password) fail("Password mpya lazima itofautiane na ya zamani");
    me.password = body.new_password;
    me.must_change_password = false;
    save(db);
    out = null;
  } else if (is("GET", "/classes")) out = db.classes;
  else if (is("GET", "/subjects")) out = db.subjects;

  // ---------------- MWALIMU ----------------
  else if (is("GET", "/teacher/assignments")) {
    teacherOnly();
    out = {
      classes: db.classes.filter((c) => me.class_ids?.includes(c.id)),
      subjects: db.subjects.filter((s) => me.subject_ids?.includes(s.id)),
    };
  } else if (is("GET", "/teacher/stats")) {
    teacherOnly();
    const rs = db.results.filter((r) => r.teacher_id === me.id);
    out = {
      students: db.students.filter((s) => s.created_by === me.id).length,
      results: rs.length,
      pending: rs.filter((r) => r.status === "submitted").length,
      approved: rs.filter((r) => r.status === "approved").length,
      rejected: rs.filter((r) => r.status === "rejected").length,
    };
  } else if (is("GET", "/teacher/students")) {
    teacherOnly();
    out = db.students
      .filter((s) => s.created_by === me.id && (!q.class_id || s.class_id === Number(q.class_id)))
      .map(studentView);
  } else if (is("POST", "/teacher/students")) {
    teacherOnly();
    if (!me.class_ids?.includes(body.class_id)) fail("Darasa hili hujapangiwa");
    if (db.students.some((s) => s.reg_number.toLowerCase() === body.reg_number.trim().toLowerCase()))
      fail("Namba ya usajili tayari ipo");
    db.students.push({
      id: nid(db.students),
      full_name: body.full_name.trim(),
      gender: body.gender,
      reg_number: body.reg_number.trim(),
      class_id: body.class_id,
      created_by: me.id,
    });
    out = { ok: true };
  } else if (match("PATCH", /^\/teacher\/students\/(\d+)$/)) {
    teacherOnly();
    const id = Number(match("PATCH", /^\/teacher\/students\/(\d+)$/)[1]);
    const student = db.students.find((item) => item.id === id && item.created_by === me.id);
    if (!student) fail("Mwanafunzi hajapatikana");
    if (!me.class_ids?.includes(body.class_id)) fail("Darasa hili hujapangiwa");
    if (body.full_name) student.full_name = body.full_name.trim();
    if (body.reg_number) {
      if (db.students.some((item) => item.id !== id && item.reg_number.toLowerCase() === body.reg_number.trim().toLowerCase()))
        fail("Namba ya usajili tayari ipo");
      student.reg_number = body.reg_number.trim();
    }
    if (body.gender) student.gender = body.gender;
    if (body.class_id) student.class_id = body.class_id;
    save(db);
    out = { ok: true };
  } else if (match("DELETE", /^\/teacher\/students\/(\d+)$/)) {
    teacherOnly();
    const id = Number(match("DELETE", /^\/teacher\/students\/(\d+)$/)[1]);
    if (db.results.some((item) => item.student_id === id)) fail("Mwanafunzi ana matokeo; yafute kwanza");
    const before = db.students.length;
    db.students = db.students.filter((item) => !(item.id === id && item.created_by === me.id));
    if (db.students.length === before) fail("Mwanafunzi hajapatikana");
    save(db);
    out = null;
  } else if (is("GET", "/teacher/results")) {
    teacherOnly();
    out = db.results.filter((r) => r.teacher_id === me.id).map(resultView).reverse();
  } else if (is("POST", "/teacher/results")) {
    teacherOnly();
    if (!me.subject_ids?.includes(body.subject_id)) fail("Somo hili hujapangiwa");
    for (const it of body.items) {
      if (!(it.marks >= 0 && it.marks <= 100)) fail("Alama ziwe kati ya 0 na 100");
      const st = db.students.find((s) => s.id === it.student_id && s.created_by === me.id);
      if (!st) fail("Mwanafunzi huyu si wako");
      const ex = db.results.find(
        (r) => r.student_id === it.student_id && r.subject_id === body.subject_id &&
               r.term === body.term && r.exam_type === body.exam_type &&
               r.year === Number(body.year || new Date().getFullYear())
      );
      if (ex) {
        if (ex.status === "approved") fail(`Matokeo ya ${st.full_name} yamefungwa na admin`);
        ex.marks = it.marks; ex.grade = gradeOf(it.marks); ex.status = "submitted"; delete ex.reject_reason;
      } else {
        db.results.push({
          id: nid(db.results), student_id: it.student_id, subject_id: body.subject_id, teacher_id: me.id,
          term: body.term, exam_type: body.exam_type, year: Number(body.year || new Date().getFullYear()),
          marks: it.marks, grade: gradeOf(it.marks), status: "submitted",
        });
      }
    }
    out = { ok: true };
  } else if (match("PUT", /^\/teacher\/results\/(\d+)$/)) {
    teacherOnly();
    const r = db.results.find((x) => x.id === Number(match("PUT", /^\/teacher\/results\/(\d+)$/)[1]) && x.teacher_id === me.id);
    if (!r) fail("Matokeo hayajapatikana");
    if (r.status === "approved") fail("Matokeo yamefungwa na admin");
    if (!(body.marks >= 0 && body.marks <= 100)) fail("Alama ziwe kati ya 0 na 100");
    r.marks = body.marks; r.grade = gradeOf(body.marks); r.status = "submitted"; delete r.reject_reason;
    out = { ok: true };
  } else if (match("DELETE", /^\/teacher\/results\/(\d+)$/)) {
    teacherOnly();
    const id = Number(match("DELETE", /^\/teacher\/results\/(\d+)$/)[1]);
    const r = db.results.find((x) => x.id === id && x.teacher_id === me.id);
    if (!r) fail("Matokeo hayajapatikana");
    if (r.status === "approved") fail("Matokeo yamefungwa na admin");
    db.results = db.results.filter((x) => x.id !== id);
    out = { ok: true };
  }

  // ---------------- ADMIN ----------------
  else if (is("GET", "/admin/stats")) {
    adminOnly();
    out = {
      teachers: db.users.filter((u) => u.role === "teacher").length,
      students: db.students.length,
      results: db.results.length,
      pending: db.results.filter((r) => r.status === "submitted").length,
    };
  } else if (is("GET", "/admin/teachers")) {
    adminOnly();
    out = db.users.filter((u) => u.role === "teacher").map((u) => ({
      id: u.id, name: u.name, email: u.email, active: u.active,
      class_ids: u.class_ids || [], subject_ids: u.subject_ids || [],
      classes: (u.class_ids || []).map(clsName), subjects: (u.subject_ids || []).map(subName),
    }));
  } else if (is("POST", "/admin/teachers")) {
    adminOnly();
    const email = body.email.trim().toLowerCase();
    if (db.users.some((u) => u.email === email)) fail("Email hii tayari imetumika");
    if (body.password.length < 6) fail("Password iwe na herufi 6 au zaidi");
    db.users.push({
      id: nid(db.users), name: body.name.trim(), email, password: body.password,
      role: "teacher", active: true, must_change_password: true,
      class_ids: body.class_ids, subject_ids: body.subject_ids,
    });
    out = { ok: true };
  } else if (match("PUT", /^\/admin\/teachers\/(\d+)$/)) {
    adminOnly();
    const u = db.users.find((x) => x.id === Number(match("PUT", /^\/admin\/teachers\/(\d+)$/)[1]));
    if (!u) fail("Mwalimu hajapatikana");
    if (body.active !== undefined) u.active = body.active;
    if (body.class_ids !== undefined) u.class_ids = body.class_ids;
    if (body.subject_ids !== undefined) u.subject_ids = body.subject_ids;
    save(db);
    out = { ok: true };
  } else if (match("POST", /^\/admin\/teachers\/(\d+)\/reset-password$/)) {
    adminOnly();
    const u = db.users.find((x) => x.id === Number(match("POST", /^\/admin\/teachers\/(\d+)\/reset-password$/)[1]));
    if (!u) fail("Mwalimu hajapatikana");
    if (!body.password || body.password.length < 8) fail("Password iwe na herufi 8 au zaidi");
    u.password = body.password;
    u.must_change_password = true;
    save(db);
    out = { ok: true };
  } else if (is("GET", "/admin/students")) {
    adminOnly();
    out = db.students.map(studentView);
  } else if (is("GET", "/admin/results")) {
    adminOnly();
    out = db.results.map(resultView).reverse();
  } else if (match("POST", /^\/admin\/results\/(\d+)\/(approve|reject)$/)) {
    adminOnly();
    const [, id, action] = match("POST", /^\/admin\/results\/(\d+)\/(approve|reject)$/);
    const r = db.results.find((x) => x.id === Number(id));
    if (!r) fail("Matokeo hayajapatikana");
    if (action === "approve") { r.status = "approved"; delete r.reject_reason; }
    else { r.status = "rejected"; r.reject_reason = body.reason || "Hakuna sababu iliyotolewa"; }
    out = { ok: true };
  } else fail(`Njia haijapatikana: ${method} ${p}`);

  save(db);
  return delay(out);
}
