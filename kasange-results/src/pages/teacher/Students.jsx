import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg } from "../../components/ui";

const empty = { full_name: "", reg_number: "", class_id: "", gender: "" };

export default function Students() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState(empty);
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState(null);
  const [assignmentError, setAssignmentError] = useState("");
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState(null);

  const load = () => api("/teacher/students").then(setStudents).catch((e) => setMsg({ text: e.message, ok: false }));

  useEffect(() => {
    load();
    let active = true;
    api("/teacher/assignments")
      .then((assignments) => {
        if (active) setClasses(assignments.classes);
      })
      .catch((error) => {
        if (active) setAssignmentError(error.message);
      });
    return () => { active = false; };
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api("/teacher/students", {
        method: "POST",
        body: JSON.stringify({ ...form, class_id: Number(form.class_id) }),
      });
      setForm({ ...empty, class_id: form.class_id }); // darasa libaki ili aendelee kuongeza
      setMsg({ text: "Mwanafunzi ameongezwa ✔", ok: true });
      load();
    } catch (err) {
      setMsg({ text: err.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  const beginEdit = (student) => {
    setEditing({
      id: student.id,
      full_name: student.full_name,
      reg_number: student.reg_number,
      class_id: String(student.class_id),
      gender: student.gender,
    });
  };

  const saveEdit = async () => {
    try {
      await api(`/teacher/students/${editing.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          full_name: editing.full_name,
          reg_number: editing.reg_number,
          class_id: Number(editing.class_id),
          gender: editing.gender,
        }),
      });
      setEditing(null);
      setMsg({ text: "Taarifa za mwanafunzi zimesasishwa", ok: true });
      load();
    } catch (error) {
      setMsg({ text: error.message, ok: false });
    }
  };

  const removeStudent = async (student) => {
    if (!window.confirm(`Futa mwanafunzi ${student.full_name}?`)) return;
    try {
      await api(`/teacher/students/${student.id}`, { method: "DELETE" });
      setMsg({ text: "Mwanafunzi amefutwa", ok: true });
      load();
    } catch (error) {
      setMsg({ text: error.message, ok: false });
    }
  };

  const shown = students.filter((s) =>
    `${s.full_name} ${s.reg_number} ${s.class_name}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader title="Unda Wanafunzi" back="/teacher" />

      <form className="panel" onSubmit={submit}>
        <h3>Mwanafunzi Mpya</h3>
        {assignmentError && <Msg msg={{ text: assignmentError, ok: false }} />}
        <div className="form-row">
          <input placeholder="Jina kamili" value={form.full_name} required
                 onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <input placeholder="Namba ya usajili (mf. KSS/2026/010)" value={form.reg_number} required
                 onChange={(e) => setForm({ ...form, reg_number: e.target.value })} />
          <select value={form.gender} required onChange={(e) => setForm({ ...form, gender: e.target.value })}>
            <option value="">-- Chagua jinsia --</option>
            <option value="F">Msichana</option>
            <option value="M">Mvulana</option>
          </select>
          <select value={form.class_id} required onChange={(e) => setForm({ ...form, class_id: e.target.value })}>
            <option value="">-- Chagua darasa --</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button className="btn" disabled={saving}>{saving ? "Inahifadhi..." : "Hifadhi"}</button>
        <Msg msg={msg} />
      </form>

      {editing && (
        <div className="panel">
          <h3>Hariri Mwanafunzi</h3>
          <div className="form-row">
            <input
              value={editing.full_name}
              onChange={(event) => setEditing({ ...editing, full_name: event.target.value })}
              placeholder="Jina kamili"
            />
            <input
              value={editing.reg_number}
              onChange={(event) => setEditing({ ...editing, reg_number: event.target.value })}
              placeholder="Namba ya usajili"
            />
            <select
              value={editing.gender}
              onChange={(event) => setEditing({ ...editing, gender: event.target.value })}
            >
              <option value="F">Msichana</option>
              <option value="M">Mvulana</option>
            </select>
            <select
              value={editing.class_id}
              onChange={(event) => setEditing({ ...editing, class_id: event.target.value })}
            >
              {classes.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
          </div>
          <button className="btn" type="button" onClick={saveEdit}>Hifadhi Mabadiliko</button>{" "}
          <button className="btn gray" type="button" onClick={() => setEditing(null)}>Ghairi</button>
        </div>
      )}

      <div className="panel">
        <h3>Wanafunzi Wangu ({students.length})</h3>
        <div className="form-row"><input placeholder="🔍 Tafuta jina, namba au darasa..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>#</th><th>Jina</th><th>Reg No.</th><th>Jinsia</th><th>Darasa</th><th>Hatua</th></tr></thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={s.id}>
                  <td>{i + 1}</td><td>{s.full_name}</td><td>{s.reg_number}</td>
                  <td>{s.gender === "F" ? "Msichana" : "Mvulana"}</td><td>{s.class_name}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn small blue" type="button" onClick={() => beginEdit(s)}>Hariri</button>{" "}
                    <button className="btn small danger" type="button" onClick={() => removeStudent(s)}>Futa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna wanafunzi bado.</p>}
        </div>
      </div>
    </>
  );
}
