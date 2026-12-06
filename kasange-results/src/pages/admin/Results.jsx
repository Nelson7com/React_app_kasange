import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg, StatusBadge } from "../../components/ui";

export default function Results() {
  const [results, setResults] = useState([]);
  const [status, setStatus] = useState("submitted");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState(null);
  const [audit, setAudit] = useState(null);
  const [auditLoading, setAuditLoading] = useState(false);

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

  const showAudit = async (resultId) => {
    setAuditLoading(true);
    setAudit(null);
    try {
      setAudit(await api(`/admin/results/${resultId}/audit`));
    } catch (error) {
      setMsg({ text: error.message, ok: false });
    } finally {
      setAuditLoading(false);
    }
  };

  const shown = results.filter(
    (r) => (!status || r.status === status) &&
      `${r.student_name} ${r.subject} ${r.class_name} ${r.teacher_name} ${r.term} ${r.exam_type} ${r.year}`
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
              <tr><th>Mwanafunzi</th><th>Darasa</th><th>Somo</th><th>Muhula</th><th>Mtihani</th><th>Mwaka</th><th>Alama</th><th>Grade</th><th>Mwalimu</th><th>Hali</th><th>Hatua</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{r.student_name}</td><td>{r.class_name}</td><td>{r.subject}</td>
                  <td>{r.term}</td><td>{r.exam_type}</td><td>{r.year}</td><td>{r.marks}</td><td>{r.grade}</td><td>{r.teacher_name}</td>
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
                    ) : r.status === "approved" ? "🔒" : "Inasubiri mwalimu"}{" "}
                    <button className="btn small gray" onClick={() => showAudit(r.id)}>Historia</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!shown.length && <p className="empty">Hakuna matokeo yanayolingana.</p>}
        </div>
      </div>
      {(auditLoading || audit) && (
        <div className="panel" aria-live="polite">
          <h3>Historia ya mabadiliko</h3>
          {auditLoading ? <p>Inapakia historia...</p> : audit.length ? (
            <ol>
              {audit.map((entry) => (
                <li key={entry.id}>
                  {entry.from_status || "imeundwa"} → {entry.to_status}
                  {entry.marks_before != null || entry.marks_after != null
                    ? ` · Alama: ${entry.marks_before ?? "—"} → ${entry.marks_after ?? "—"}`
                    : ""}
                  {entry.reason ? ` — ${entry.reason}` : ""}
                  {" · "}{entry.created_at ? new Date(entry.created_at).toLocaleString() : ""}
                  {" · "}{entry.actor_email || `Akaunti #${entry.user_id}`}
                </li>
              ))}
            </ol>
          ) : <p>Hakuna mabadiliko yaliyorekodiwa.</p>}
          <button className="btn small gray" onClick={() => setAudit(null)}>Funga</button>
        </div>
      )}
    </>
  );
}
