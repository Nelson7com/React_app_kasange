import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg } from "../../components/ui";
import { passwordError } from "../../utils";

const empty = { name: "", email: "", password: "", class_ids: [], subject_ids: [] };

export default function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState(null);
  const [lookupError, setLookupError] = useState("");
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null);
  const [resetting, setResetting] = useState(null);
  const [newPassword, setNewPassword] = useState("");

  const load = () => api("/admin/teachers").then(setTeachers).catch((e) => setMsg({ text: e.message, ok: false }));
  useEffect(() => {
    load();
    let active = true;
    Promise.all([api("/classes"), api("/subjects")])
      .then(([classList, subjectList]) => {
        if (active) {
          setClasses(classList);
          setSubjects(subjectList);
        }
      })
      .catch((error) => {
        if (active) setLookupError(error.message);
      });
    return () => { active = false; };
  }, []);

  const toggle = (key, id) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id] }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.class_ids.length || !form.subject_ids.length)
      return setMsg({ text: "Chagua angalau darasa moja na somo moja", ok: false });
    const passwordProblem = passwordError(form.password);
    if (passwordProblem)
      return setMsg({ text: passwordProblem, ok: false });
    setSaving(true);
    try {
      await api("/admin/teachers", { method: "POST", body: JSON.stringify(form) });
      setForm(empty);
      setMsg({ text: "Akaunti ya mwalimu imeundwa ✔", ok: true });
      load();
    } catch (err) {
      setMsg({ text: err.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  const setActive = async (t, active) => {
    if (!active && !window.confirm(`Zima akaunti ya ${t.name}? Hataweza kuingia.`)) return;
    try {
      await api(`/admin/teachers/${t.id}`, { method: "PUT", body: JSON.stringify({ active }) });
      setMsg({ text: active ? "Akaunti imewashwa" : "Akaunti imezimwa", ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const beginEdit = (teacher) => {
    setEditing({
      id: teacher.id,
      name: teacher.name,
      class_ids: teacher.class_ids || [],
      subject_ids: teacher.subject_ids || [],
    });
    setMsg(null);
  };

  const toggleEdit = (key, id) => {
    setEditing((current) => ({
      ...current,
      [key]: current[key].includes(id)
        ? current[key].filter((value) => value !== id)
        : [...current[key], id],
    }));
  };

  const saveAssignments = async () => {
    if (!editing.class_ids.length || !editing.subject_ids.length) {
      setMsg({ text: "Mwalimu lazima apangiwe darasa na somo angalau moja", ok: false });
      return;
    }
    try {
      await api(`/admin/teachers/${editing.id}`, {
        method: "PUT",
        body: JSON.stringify({
          class_ids: editing.class_ids,
          subject_ids: editing.subject_ids,
        }),
      });
      setEditing(null);
      setMsg({ text: "Madarasa na masomo ya mwalimu yamesasishwa ✔", ok: true });
      load();
    } catch (error) {
      setMsg({ text: error.message, ok: false });
    }
  };

  const reset = async (t) => {
    const passwordProblem = passwordError(newPassword);
    if (passwordProblem) {
      setMsg({ text: passwordProblem, ok: false });
      return;
    }
    try {
      await api(`/admin/teachers/${t.id}/reset-password`, {
        method: "POST",
        body: JSON.stringify({ password: newPassword }),
      });
      setResetting(null);
      setNewPassword("");
      setMsg({ text: `Password ya ${t.name} imebadilishwa ✔`, ok: true });
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const shown = teachers.filter((t) => `${t.name} ${t.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <PageHeader title="Walimu" back="/admin" />

      <form className="panel" onSubmit={submit}>
        <h3>Unda Akaunti ya Mwalimu</h3>
        {lookupError && <Msg msg={{ text: lookupError, ok: false }} />}
        <div className="form-row">
          <input placeholder="Jina kamili" value={form.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input type="email" placeholder="Email" value={form.email} required onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input type="password" placeholder="Password ya mwanzo (herufi 8+)" value={form.password} required minLength={8}
                 onChange={(e) => setForm({ ...form, password: e.target.value })} />
        </div>

        <span className="field-label">Madarasa anayofundisha</span>
        <div className="check-group">
          {classes.map((c) => (
            <label key={c.id}><input type="checkbox" checked={form.class_ids.includes(c.id)} onChange={() => toggle("class_ids", c.id)} /> {c.name}</label>
          ))}
        </div>

        <span className="field-label">Masomo anayofundisha</span>
        <div className="check-group">
          {subjects.map((s) => (
            <label key={s.id}><input type="checkbox" checked={form.subject_ids.includes(s.id)} onChange={() => toggle("subject_ids", s.id)} /> {s.name}</label>
          ))}
        </div>

        <button className="btn" disabled={saving}>{saving ? "Inaunda..." : "Unda Akaunti"}</button>
        <Msg msg={msg} />
      </form>

      {editing && (
        <div className="panel">
          <h3>Panga {editing.name}</h3>
          <span className="field-label">Madarasa</span>
          <div className="check-group">
            {classes.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={editing.class_ids.includes(item.id)}
                  onChange={() => toggleEdit("class_ids", item.id)}
                /> {item.name}
              </label>
            ))}
          </div>
          <span className="field-label">Masomo</span>
          <div className="check-group">
            {subjects.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={editing.subject_ids.includes(item.id)}
                  onChange={() => toggleEdit("subject_ids", item.id)}
                /> {item.name}
              </label>
            ))}
          </div>
          <button className="btn" type="button" onClick={saveAssignments}>Hifadhi Mpangilio</button>{" "}
          <button className="btn gray" type="button" onClick={() => setEditing(null)}>Ghairi</button>
        </div>
      )}

      {resetting && (
        <div className="panel">
          <h3>Reset Password: {resetting.name}</h3>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            value={newPassword}
            onChange={(event) => setNewPassword(event.target.value)}
            placeholder="Password mpya (herufi 8+)"
          />
          <div style={{ marginTop: 12 }}>
            <button className="btn" type="button" onClick={() => reset(resetting)}>Badilisha na kumlazimisha kubadilisha</button>{" "}
            <button className="btn gray" type="button" onClick={() => { setResetting(null); setNewPassword(""); }}>Ghairi</button>
          </div>
        </div>
      )}

      <div className="panel">
        <h3>Orodha ya Walimu ({teachers.length})</h3>
        <div className="form-row"><input placeholder="🔍 Tafuta jina au email..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Jina</th><th>Email</th><th>Madarasa</th><th>Masomo</th><th>Hali</th><th>Hatua</th></tr></thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id} className={t.active ? "" : "inactive-row"}>
                  <td>{t.name}</td><td>{t.email}</td>
                  <td>{t.classes.join(", ")}</td><td>{t.subjects.join(", ")}</td>
                  <td>{t.active ? "Hai" : "Imezimwa"}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <button className="btn small blue" onClick={() => beginEdit(t)}>Panga</button>{" "}
                    <button className="btn small gray" onClick={() => { setResetting(t); setNewPassword(""); }}>Reset password</button>{" "}
                    {t.active
                      ? <button className="btn small danger" onClick={() => setActive(t, false)}>Zima</button>
                      : <button className="btn small" onClick={() => setActive(t, true)}>Washa</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna walimu bado.</p>}
        </div>
      </div>
    </>
  );
}
