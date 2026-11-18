import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg } from "../../components/ui";

const empty = { full_name: "", reg_number: "", class_id: "" };

export default function Students() {
  const [students, setStudents] = useState([]);
  const [classes, setClasses] = useState([]);
  const [form, setForm] = useState(empty);
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = () => api("/teacher/students").then(setStudents).catch((e) => setMsg({ text: e.message, ok: false }));

  useEffect(() => {
    load();
    api("/teacher/assignments").then((a) => setClasses(a.classes)).catch(() => {});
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

  const shown = students.filter((s) =>
    `${s.full_name} ${s.reg_number} ${s.class_name}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader title="Unda Wanafunzi" back="/teacher" />

      <form className="panel" onSubmit={submit}>
        <h3>Mwanafunzi Mpya</h3>
        <div className="form-row">
          <input placeholder="Jina kamili" value={form.full_name} required
                 onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
          <input placeholder="Namba ya usajili (mf. KSS/2026/010)" value={form.reg_number} required
                 onChange={(e) => setForm({ ...form, reg_number: e.target.value })} />
          <select value={form.class_id} required onChange={(e) => setForm({ ...form, class_id: e.target.value })}>
            <option value="">-- Chagua darasa --</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <button className="btn" disabled={saving}>{saving ? "Inahifadhi..." : "Hifadhi"}</button>
        <Msg msg={msg} />
      </form>

      <div className="panel">
        <h3>Wanafunzi Wangu ({students.length})</h3>
        <div className="form-row"><input placeholder="🔍 Tafuta jina, namba au darasa..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>#</th><th>Jina</th><th>Reg No.</th><th>Darasa</th></tr></thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={s.id}><td>{i + 1}</td><td>{s.full_name}</td><td>{s.reg_number}</td><td>{s.class_name}</td></tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna wanafunzi bado.</p>}
        </div>
      </div>
    </>
  );
}
