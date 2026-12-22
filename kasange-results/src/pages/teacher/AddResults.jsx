import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/api";
import { gradeOf } from "../../utils";
import { PageHeader, Msg } from "../../components/ui";

export default function AddResults() {
  const [assign, setAssign] = useState({ classes: [], subjects: [] });
  const [students, setStudents] = useState([]);
  const [existing, setExisting] = useState([]);
  const [marks, setMarks] = useState({});
  const [f, setF] = useState({ class_id: "", subject_id: "", term: "Term 1", exam_type: "Midterm", year: String(new Date().getFullYear()) });
  const [msg, setMsg] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [loadingData, setLoadingData] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    api("/teacher/assignments")
      .then((assignments) => {
        if (active) setAssign(assignments);
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      });
    return () => { active = false; };
  }, []);

  // Pakia wanafunzi wa darasa + matokeo yaliyopo (kujaza alama za zamani)
  useEffect(() => {
    let active = true;
    if (!f.class_id) {
      setStudents([]);
      setExisting([]);
      setLoadingData(false);
      return () => { active = false; };
    }

    setLoadError("");
    setLoadingData(true);
    setStudents([]);
    setExisting([]);
    setMarks({});
    Promise.all([
      api(`/teacher/students?class_id=${f.class_id}`),
      api("/teacher/results"),
    ])
      .then(([classStudents, results]) => {
        if (active) {
          setStudents(classStudents);
          setExisting(results);
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message);
      })
      .finally(() => {
        if (active) setLoadingData(false);
      });

    return () => { active = false; };
  }, [f.class_id]);

  const locked = useMemo(() => {
    const m = {};
    existing.forEach((r) => {
      if (
        r.subject_id === Number(f.subject_id) &&
        r.term === f.term &&
        r.exam_type === f.exam_type &&
        String(r.year || new Date().getFullYear()) === f.year
      ) {
        m[r.student_id] = r;
      }
    });
    return m;
  }, [existing, f.subject_id, f.term, f.exam_type, f.year]);

  useEffect(() => {
    const m = {};
    Object.values(locked).forEach((r) => { m[r.student_id] = String(r.marks); });
    setMarks(m);
  }, [locked]);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    const items = students
      .filter((s) => marks[s.id] !== undefined && marks[s.id] !== "" && !locked[s.id])
      .map((s) => ({ student_id: s.id, marks: Number(marks[s.id]) }));

    if (!items.length) return setMsg({ text: "Weka alama angalau ya mwanafunzi mmoja", ok: false });
    if (items.some((i) => Number.isNaN(i.marks) || i.marks < 0 || i.marks > 100))
      return setMsg({ text: "Alama ziwe kati ya 0 na 100", ok: false });

    setSaving(true);
    try {
      const submitted = await api("/teacher/results", {
        method: "POST",
        body: JSON.stringify({
          class_id: Number(f.class_id), subject_id: Number(f.subject_id),
          term: f.term, exam_type: f.exam_type, year: Number(f.year), items,
        }),
      });
      setMsg({
        text: submitted.offline
          ? `Matokeo ${items.length} yamewekwa kwenye foleni ya offline; yatatumwa mtandao ukirudi`
          : `Matokeo ${items.length} yametumwa ✔`,
        ok: true,
      });
      try {
        setExisting(await api("/teacher/results"));
        setLoadError("");
      } catch (error) {
        setLoadError(`Matokeo yamehifadhiwa, lakini orodha haikuweza kusasishwa: ${error.message}`);
      }
    } catch (err) {
      setMsg({ text: err.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  const ready = f.class_id && f.subject_id;

  return (
    <>
      <PageHeader title="Weka Matokeo" back="/teacher" />
      {loadError && <Msg msg={{ text: loadError, ok: false }} />}

      <div className="panel">
        <div className="form-row">
          <div>
            <span className="field-label">Darasa</span>
            <select style={{ width: "100%" }} value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value })}>
              <option value="">-- Chagua --</option>
              {assign.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <span className="field-label">Somo</span>
            <select style={{ width: "100%" }} value={f.subject_id} onChange={(e) => setF({ ...f, subject_id: e.target.value })}>
              <option value="">-- Chagua --</option>
              {assign.subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <span className="field-label">Muhula</span>
            <select style={{ width: "100%" }} value={f.term} onChange={(e) => setF({ ...f, term: e.target.value })}>
              <option>Term 1</option><option>Term 2</option>
            </select>
          </div>
          <div>
            <span className="field-label">Mtihani</span>
            <select style={{ width: "100%" }} value={f.exam_type} onChange={(e) => setF({ ...f, exam_type: e.target.value })}>
              <option>Midterm</option><option>Terminal</option><option>Annual</option>
            </select>
          </div>
          <div>
            <span className="field-label">Mwaka</span>
            <input type="number" min="2000" max="2100" value={f.year} onChange={(e) => setF({ ...f, year: e.target.value })} />
          </div>
        </div>
      </div>

      {ready && (
        <form className="panel" onSubmit={submit}>
          <h3>Alama za wanafunzi ({students.length})</h3>
          {loadingData && <p className="empty">Inapakia wanafunzi na matokeo...</p>}
          {!students.length ? (
            <p className="empty">Hakuna wanafunzi kwenye darasa hili. Anza kwa kuunda wanafunzi.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>#</th><th>Mwanafunzi</th><th>Reg No.</th><th style={{ width: 150 }}>Alama (0-100)</th><th>Grade</th><th>Hali</th></tr></thead>
                <tbody>
                  {students.map((s, i) => {
                    const existingResult = locked[s.id];
                    const isLocked = Boolean(existingResult);
                    const v = marks[s.id] ?? "";
                    return (
                      <tr key={s.id}>
                        <td>{i + 1}</td><td>{s.full_name}</td><td>{s.reg_number}</td>
                        <td>
                          <input type="number" min="0" max="100" style={{ width: 100 }} disabled={isLocked} value={v}
                                 onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })} />
                        </td>
                        <td>{v !== "" && v >= 0 && v <= 100 ? gradeOf(Number(v)) : "–"}</td>
                        <td>{existingResult ? (
                          existingResult.status === "approved" ? "🔒 Imeidhinishwa"
                            : existingResult.status === "rejected" ? "Imekataliwa — hariri kwenye Historia"
                              : "Imetumwa — hariri kwenye Historia"
                        ) : ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <br />
          <button className="btn" disabled={saving || !students.length}>{saving ? "Inatuma..." : "Tuma Matokeo"}</button>
          <Msg msg={msg} />
        </form>
      )}
    </>
  );
}
