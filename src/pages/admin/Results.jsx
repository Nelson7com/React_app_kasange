import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg, StatusBadge } from "../../components/ui";

export default function Results() {
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("submitted");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState(null);

  const load = () => api("/admin/results").then(setResults).catch((e) => setMsg({ text: e.message, ok: false }));
  useEffect(() => { load(); }, []);

  const approve = async (id) => {
    try {
      await api(`/admin/results/${id}/approve`, { method: "POST" });
      setMsg({ text: "Matokeo yameidhinishwa ✔", ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const reject = async (id) => {
    const reason = window.prompt("Andika sababu ya kukataa (mwalimu ataiona):");
    if (reason === null) return;
    try {
      await api(`/admin/results/${id}/reject`, { method: "POST", body: JSON.stringify({ reason }) });
      setMsg({ text: "Matokeo yamekataliwa, mwalimu ataona sababu", ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const approveAll = async () => {
    const list = shown.filter((r) => r.status === "submitted");
    if (!list.length || !window.confirm(`Idhinisha matokeo ${list.length} yaliyo kwenye orodha?`)) return;
    try {
      for (const r of list) await api(`/admin/results/${r.id}/approve`, { method: "POST" });
      setMsg({ text: `Matokeo ${list.length} yameidhinishwa ✔`, ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const shown = results.filter(
    (r) => (!status || r.status === status) &&
      `${r.student_name} ${r.subject} ${r.class_name} ${r.teacher_name} ${r.term} ${r.exam_type}`
        .toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader title="Matokeo Yote" back="/admin" />
      <div className="panel">
        <div className="form-row">
          <input placeholder="🔍 Tafuta mwanafunzi, somo, darasa, mwalimu..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Hali zote</option>
            <option value="submitted">Yanayosubiri idhini</option>
            <option value="approved">Yaliyoidhinishwa</option>
            <option value="rejected">Yaliyokataliwa</option>
          </select>
          <button className="btn" type="button" style={{ flex: "0 0 auto" }} onClick={approveAll}>✔ Idhinisha yote kwenye orodha</button>
        </div>
        <Msg msg={msg} />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Mwanafunzi</th><th>Darasa</th><th>Somo</th><th>Muhula</th><th>Mtihani</th><th>Alama</th><th>Grade</th><th>Mwalimu</th><th>Hali</th><th>Hatua</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{r.student_name}</td><td>{r.class_name}</td><td>{r.subject}</td>
                  <td>{r.term}</td><td>{r.exam_type}</td><td>{r.marks}</td><td>{r.grade}</td><td>{r.teacher_name}</td>
                  <td>
                    <StatusBadge status={r.status} />
                    {r.status === "rejected" && <div className="reject-note">{r.reject_reason}</div>}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {r.status === "submitted" ? (
                      <>
                        <button className="btn small" onClick={() => approve(r.id)}>Idhinisha</button>{" "}
                        <button className="btn small danger" onClick={() => reject(r.id)}>Kataa</button>
                      </>
                    ) : r.status === "approved" ? "🔒" : "Inasubiri mwalimu"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna matokeo yanayolingana.</p>}
        </div>
      </div>
    </>
  );
}
