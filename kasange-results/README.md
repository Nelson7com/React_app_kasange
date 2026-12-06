# Kasange Results - Frontend (React + Vite)

## Kuendesha
```bash
npm install
npm run dev        # default Vite port 5173, au 5174 ikiwa tovuti ya shule tayari inatumika
```

## Hali ya majaribio (mock) na FastAPI halisi
Faili `.env`:
```
VITE_MOCK=false    # tumia FastAPI halisi
VITE_API_URL=http://127.0.0.1:8000
```
Weka `VITE_MOCK=false` ukishaunganisha FastAPI, kisha anza upya `npm run dev`.

Weka akaunti ya admin na walimu kupitia FastAPI. Katika development,
credentials za admin hutolewa na `ADMIN_EMAIL` na `ADMIN_PASSWORD` katika
`Fastapi/.env`.

## Endpoints ambazo FastAPI inapaswa kuwa nazo
(Rejea `src/api/mock.js`, ndiyo mfano kamili wa jibu la kila endpoint.)

| Method | Njia | Role | Maelezo |
|---|---|---|---|
| POST | /auth/login (form: username, password) | wote | rudisha `{access_token, role, name}` |
| GET | /classes, /subjects | wote | orodha |
| GET | /teacher/assignments | teacher | `{classes:[...], subjects:[...]}` alizopangiwa |
| GET | /teacher/stats | teacher | `{students, results, pending, approved, rejected}` |
| GET/POST | /teacher/students (?class_id=) | teacher | wanafunzi wake |
| GET/POST | /teacher/results | teacher | POST: `{class_id, subject_id, term, exam_type, items:[{student_id, marks}]}` |
| PUT/DELETE | /teacher/results/{id} | teacher | PUT `{marks}`; matokeo yenye historia hayawezi kufutwa ili kuhifadhi audit trail |
| GET | /admin/stats | admin | `{teachers, students, results, pending}` |
| GET/POST | /admin/teachers | admin | POST `{name,email,password,class_ids,subject_ids}` |
| PUT | /admin/teachers/{id} | admin | `{active}` |
| GET | /classes, /subjects | wote | orodha ya madarasa na masomo |
| POST/PATCH/DELETE | /admin/classes | admin | Simamia madarasa; kufuta darasa linalotumika hairuhusiwi |
| POST/PATCH/DELETE | /admin/subjects | admin | Simamia masomo; kufuta somo linalotumika hairuhusiwi |
| POST | /admin/teachers/{id}/reset-password | admin | `{password}` |
| GET | /admin/students | admin | wanafunzi wote |
| GET | /admin/results | admin | matokeo yote |
| POST | /admin/results/{id}/approve | admin | idhinisha |
| POST | /admin/results/{id}/reject | admin | `{reason}` |

Muundo wa result: `{id, student_id, student_name, reg_number, class_name, subject_id, subject, term, exam_type, marks, grade, status, reject_reason, teacher_name}`
`status`: `submitted` | `approved` | `rejected`

Kumbuka CORS kwenye FastAPI: allow_origins=["http://localhost:5173"].
