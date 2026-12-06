import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader } from "../../components/ui";

export default function Students() {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [cls, setCls] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    api("/admin/students").then(setStudents).catch((e) => setError(e.message));
  }, []);

  const classNames = [...new Set(students.map((s) => s.class_name))];
  const shown = students.filter(
    (s) => (!cls || s.class_name === cls) &&
      `${s.full_name} ${s.reg_number} ${s.teacher_name}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader title="Wanafunzi Wote" back="/admin" />
      <div className="panel">
        <div className="form-row">
          <input placeholder="🔍 Tafuta jina, namba au mwalimu..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={cls} onChange={(e) => setCls(e.target.value)}>
            <option value="">Madarasa yote</option>
            {classNames.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
        {error && <p className="msg-err">{error}</p>}
        <p>Jumla: <b>{shown.length}</b></p>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>#</th><th>Jina</th><th>Reg No.</th><th>Jinsia</th><th>Darasa</th><th>Aliyeunda (mwalimu)</th></tr></thead>
            <tbody>
              {shown.map((s, i) => (
                <tr key={s.id}><td>{i + 1}</td><td>{s.full_name}</td><td>{s.reg_number}</td><td>{s.gender === "F" ? "Msichana" : "Mvulana"}</td><td>{s.class_name}</td><td>{s.teacher_name}</td></tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna wanafunzi.</p>}
        </div>
      </div>
    </>
  );
}
