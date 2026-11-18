import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg } from "../../components/ui";

const empty = { name: "", email: "", password: "", class_ids: [], subject_ids: [] };

export default function Teachers() {
  const [teachers, setTeachers] = useState([]);
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [form, setForm] = useState(empty);
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");

  const load = () => api("/admin/teachers").then(setTeachers).catch((e) => setMsg({ text: e.message, ok: false }));
  useEffect(() => {
    load();
    api("/classes").then(setClasses);
    api("/subjects").then(setSubjects);
  }, []);

  const toggle = (key, id) =>
    setForm((f) => ({ ...f, [key]: f[key].includes(id) ? f[key].filter((x) => x !== id) : [...f[key], id] }));

  const submit = async (e) => {
    e.preventDefault();
    if (!form.class_ids.length || !form.subject_ids.length)
      return setMsg({ text: "Chagua angalau darasa moja na somo moja", ok: false });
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

  const reset = async (t) => {
    const password = window.prompt(`Weka password mpya ya ${t.name} (angalau herufi 6):`);
    if (!password) return;
    try {
      await api(`/admin/teachers/${t.id}/reset-password`, { method: "POST", body: JSON.stringify({ password }) });
      setMsg({ text: `Password ya ${t.name} imebadilishwa ✔`, ok: true });
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const shown = teachers.filter((t) => `${t.name} ${t.email}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <PageHeader title="Walimu" back="/admin" />

      <form className="panel" onSubmit={submit}>
        <h3>Unda Akaunti ya Mwalimu</h3>
        <div className="form-row">
          <input placeholder="Jina kamili" value={form.name} required onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <input type="email" placeholder="Email" value={form.email} required onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input type="text" placeholder="Password ya mwanzo (herufi 6+)" value={form.password} required minLength={6}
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
                    <button className="btn small blue" onClick={() => reset(t)}>Reset password</button>{" "}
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
