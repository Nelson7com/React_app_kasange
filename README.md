# Kasange Results - Frontend (React + Vite)

## Kuendesha
```bash
npm install
npm run dev        # fungua http://localhost:5173
```

## Hali ya majaribio (mock) na FastAPI halisi
Faili `.env`:
```
VITE_MOCK=true     # data iko kwenye browser, haihitaji backend
VITE_API_URL=http://127.0.0.1:8000
```
Weka `VITE_MOCK=false` ukishaunganisha FastAPI, kisha anza upya `npm run dev`.

Akaunti za majaribio (mock): 
- admin@shule.com / admin123
- mwalimu@shule.com / mwalimu123

## Endpoints ambazo FastAPI inapaswa kuwa nazo
(Rejea `src/api/mock.js`, ndiyo mfano kamili wa jibu la kila endpoint.)

| Method | Njia | Role | Maelezo |
|---|---|---|---|
| POST | /login (form: username, password) | wote | rudisha `{access_token, role, name}` |
| GET | /classes, /subjects | wote | orodha |
| GET | /teacher/assignments | teacher | `{classes:[...], subjects:[...]}` alizopangiwa |
| GET | /teacher/stats | teacher | `{students, results, pending, approved, rejected}` |
| GET/POST | /teacher/students (?class_id=) | teacher | wanafunzi wake |
| GET/POST | /teacher/results | teacher | POST: `{class_id, subject_id, term, exam_type, items:[{student_id, marks}]}` |
| PUT/DELETE | /teacher/results/{id} | teacher | PUT `{marks}`; kataa kama status ni approved |
| GET | /admin/stats | admin | `{teachers, students, results, pending}` |
| GET/POST | /admin/teachers | admin | POST `{name,email,password,class_ids,subject_ids}` |
| PUT | /admin/teachers/{id} | admin | `{active}` |
| POST | /admin/teachers/{id}/reset-password | admin | `{password}` |
| GET | /admin/students | admin | wanafunzi wote |
| GET | /admin/results | admin | matokeo yote |
| POST | /admin/results/{id}/approve | admin | idhinisha |
| POST | /admin/results/{id}/reject | admin | `{reason}` |

Muundo wa result: `{id, student_id, student_name, reg_number, class_name, subject_id, subject, term, exam_type, marks, grade, status, reject_reason, teacher_name}`
`status`: `submitted` | `approved` | `rejected`

Kumbuka CORS kwenye FastAPI: allow_origins=["http://localhost:5173"].
