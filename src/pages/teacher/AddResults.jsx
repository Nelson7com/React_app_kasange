import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/api";
import { gradeOf } from "../../utils";
import { PageHeader, Msg } from "../../components/ui";

export default function AddResults() {
  const [assign, setAssign] = useState({ classes: [], subjects: [] });
  const [students, setStudents] = useState([]);
  const [existing, setExisting] = useState([]);
  const [marks, setMarks] = useState({});
  const [f, setF] = useState({ class_id: "", subject_id: "", term: "Term 1", exam_type: "Midterm" });
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api("/teacher/assignments").then(setAssign).catch(() => {});
  }, []);

  // Pakia wanafunzi wa darasa + matokeo yaliyopo (kujaza alama za zamani)
  useEffect(() => {
    if (!f.class_id) { setStudents([]); return; }
    api(`/teacher/students?class_id=${f.class_id}`).then(setStudents).catch(() => {});
    api("/teacher/results").then(setExisting).catch(() => {});
  }, [f.class_id]);

  const locked = useMemo(() => {
    const m = {};
    existing.forEach((r) => {
      if (r.subject_id === Number(f.subject_id) && r.term === f.term && r.exam_type === f.exam_type) {
        m[r.student_id] = r;
      }
    });
    return m;
  }, [existing, f.subject_id, f.term, f.exam_type]);

  useEffect(() => {
    const m = {};
    Object.values(locked).forEach((r) => { m[r.student_id] = String(r.marks); });
    setMarks(m);
  }, [locked]);

  const submit = async (e) => {
    e.preventDefault();
    setMsg(null);
    const items = students
      .filter((s) => marks[s.id] !== undefined && marks[s.id] !== "" && locked[s.id]?.status !== "approved")
      .map((s) => ({ student_id: s.id, marks: Number(marks[s.id]) }));

    if (!items.length) return setMsg({ text: "Weka alama angalau ya mwanafunzi mmoja", ok: false });
    if (items.some((i) => Number.isNaN(i.marks) || i.marks < 0 || i.marks > 100))
      return setMsg({ text: "Alama ziwe kati ya 0 na 100", ok: false });

    setSaving(true);
    try {
      await api("/teacher/results", {
        method: "POST",
        body: JSON.stringify({
          class_id: Number(f.class_id), subject_id: Number(f.subject_id),
          term: f.term, exam_type: f.exam_type, items,
        }),
      });
      setMsg({ text: `Matokeo ${items.length} yametumwa ✔`, ok: true });
      api("/teacher/results").then(setExisting);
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
        </div>
      </div>

      {ready && (
        <form className="panel" onSubmit={submit}>
          <h3>Alama za wanafunzi ({students.length})</h3>
          {!students.length ? (
            <p className="empty">Hakuna wanafunzi kwenye darasa hili. Anza kwa kuunda wanafunzi.</p>
          ) : (
            <div className="table-wrap">
              <table className="data">
                <thead><tr><th>#</th><th>Mwanafunzi</th><th>Reg No.</th><th style={{ width: 150 }}>Alama (0-100)</th><th>Grade</th><th>Hali</th></tr></thead>
                <tbody>
                  {students.map((s, i) => {
                    const isLocked = locked[s.id]?.status === "approved";
                    const v = marks[s.id] ?? "";
                    return (
                      <tr key={s.id}>
                        <td>{i + 1}</td><td>{s.full_name}</td><td>{s.reg_number}</td>
                        <td>
                          <input type="number" min="0" max="100" style={{ width: 100 }} disabled={isLocked} value={v}
                                 onChange={(e) => setMarks({ ...marks, [s.id]: e.target.value })} />
                        </td>
                        <td>{v !== "" && v >= 0 && v <= 100 ? gradeOf(Number(v)) : "–"}</td>
                        <td>{isLocked ? "🔒 Imefungwa" : locked[s.id] ? "Imetumwa (unaweza kubadilisha)" : ""}</td>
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
