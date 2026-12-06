import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { PageHeader, Msg, StatusBadge } from "../../components/ui";

export default function MyResults() {
  const [results, setResults] = useState([]);
  const [editId, setEditId] = useState(null);
  const [newMarks, setNewMarks] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [msg, setMsg] = useState(null);

  const load = () => api("/teacher/results").then(setResults).catch((e) => setMsg({ text: e.message, ok: false }));
  useEffect(() => { load(); }, []);

  const save = async (id) => {
    const result = results.find((item) => item.id === id);
    if (result?.status === "rejected" &&
        !window.confirm("Hifadhi alama mpya na utume matokeo haya tena kwa admin?")) return;
    try {
      await api(`/teacher/results/${id}`, { method: "PUT", body: JSON.stringify({ marks: Number(newMarks) }) });
      setEditId(null);
      setMsg({ text: "Matokeo yamebadilishwa ✔", ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const remove = async (id) => {
    if (!window.confirm("Una uhakika unataka kufuta matokeo haya?")) return;
    try {
      await api(`/teacher/results/${id}`, { method: "DELETE" });
      setMsg({ text: "Matokeo yamefutwa", ok: true });
      load();
    } catch (e) { setMsg({ text: e.message, ok: false }); }
  };

  const shown = results.filter(
    (r) =>
      (!status || r.status === status) &&
      `${r.student_name} ${r.subject} ${r.class_name} ${r.term} ${r.exam_type}`.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <PageHeader title="Historia ya Matokeo Niliyotuma" back="/teacher" />
      <div className="panel">
        <div className="form-row">
          <input placeholder="🔍 Tafuta mwanafunzi, somo, darasa..." value={search} onChange={(e) => setSearch(e.target.value)} />
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Hali zote</option>
            <option value="submitted">Imetumwa</option>
            <option value="approved">Imeidhinishwa</option>
            <option value="rejected">Imekataliwa</option>
          </select>
        </div>
        <Msg msg={msg} />

        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr><th>Mwanafunzi</th><th>Darasa</th><th>Somo</th><th>Muhula</th><th>Mtihani</th><th>Mwaka</th><th>Alama</th><th>Grade</th><th>Hali</th><th>Hatua</th></tr>
            </thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.id}>
                  <td>{r.student_name}</td><td>{r.class_name}</td><td>{r.subject}</td>
                  <td>{r.term}</td><td>{r.exam_type}</td><td>{r.year}</td>
                  <td>
                    {editId === r.id
                      ? <input type="number" min="0" max="100" style={{ width: 70 }} value={newMarks} onChange={(e) => setNewMarks(e.target.value)} />
                      : r.marks}
                  </td>
                  <td>{r.grade}</td>
                  <td>
                    <StatusBadge status={r.status} />
                    {r.status === "rejected" && <div className="reject-note">Sababu: {r.reject_reason}</div>}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {r.status === "approved" ? "🔒 Imefungwa" : editId === r.id ? (
                      <>
                        <button className="btn small" onClick={() => save(r.id)}>Hifadhi</button>{" "}
                        <button className="btn small gray" onClick={() => setEditId(null)}>Ghairi</button>
                      </>
                    ) : (
                      <>
                        <button className="btn small blue" onClick={() => { setEditId(r.id); setNewMarks(r.marks); }}>Hariri</button>{" "}
                        <button className="btn small danger" onClick={() => remove(r.id)}>Futa</button>
                      </>
                    )}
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
