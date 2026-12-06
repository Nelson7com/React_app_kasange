import { useEffect, useMemo, useState } from "react";
import { api } from "../../api/api";
import { PageHeader } from "../../components/ui";

export default function Reports() {
  const [results, setResults] = useState([]);
  const [f, setF] = useState({ class_name: "", subject: "", term: "", exam_type: "", onlyApproved: true });
  const [error, setError] = useState("");

  useEffect(() => { api("/admin/results").then(setResults).catch((e) => setError(e.message)); }, []);

  const opts = (key) => [...new Set(results.map((r) => r[key]))].filter(Boolean);

  const rows = useMemo(
    () => results.filter((r) =>
      (!f.class_name || r.class_name === f.class_name) &&
      (!f.subject || r.subject === f.subject) &&
      (!f.term || r.term === f.term) &&
      (!f.exam_type || r.exam_type === f.exam_type) &&
      (!f.onlyApproved || r.status === "approved")),
    [results, f]
  );

  const avg = rows.length ? (rows.reduce((a, r) => a + r.marks, 0) / rows.length).toFixed(1) : "–";
  const passed = rows.filter((r) => r.marks >= 30).length;

  const downloadCsv = () => {
    const head = ["Mwanafunzi", "Reg No", "Darasa", "Somo", "Muhula", "Mtihani", "Alama", "Grade", "Mwalimu", "Hali"];
    const esc = (value) => {
      let text = String(value ?? "");
      if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`;
      return `"${text.replace(/"/g, '""')}"`;
    };
    const lines = [head.map(esc).join(",")].concat(
      rows.map((r) => [r.student_name, r.reg_number, r.class_name, r.subject, r.term, r.exam_type, r.marks, r.grade, r.teacher_name, r.status].map(esc).join(","))
    );
    const blob = new Blob(["﻿" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "matokeo.csv"; // inafunguka kwenye Excel
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const sel = (key, label, list) => (
    <select value={f[key]} onChange={(e) => setF({ ...f, [key]: e.target.value })}>
      <option value="">{label}</option>
      {list.map((o) => <option key={o}>{o}</option>)}
    </select>
  );

  return (
    <>
      <PageHeader title="Ripoti za Matokeo" back="/admin" />
      <div className="panel">
        <div className="form-row">
          {sel("class_name", "Madarasa yote", opts("class_name"))}
          {sel("subject", "Masomo yote", opts("subject"))}
          {sel("term", "Miuhula yote", opts("term"))}
          {sel("exam_type", "Mitihani yote", opts("exam_type"))}
        </div>
        <label style={{ fontSize: 14 }}>
          <input type="checkbox" checked={f.onlyApproved} onChange={(e) => setF({ ...f, onlyApproved: e.target.checked })} />{" "}
          Matokeo yaliyoidhinishwa tu
        </label>
        {error && <p className="msg-err">{error}</p>}

        <p>
          Rekodi: <b>{rows.length}</b> &nbsp;|&nbsp; Wastani: <b>{avg}</b> &nbsp;|&nbsp; Waliofaulu (30+): <b>{passed}</b> &nbsp;|&nbsp; Walioshindwa: <b>{rows.length - passed}</b>
        </p>
        <button className="btn" onClick={downloadCsv} disabled={!rows.length}>⬇ Pakua Excel (CSV)</button>{" "}
        <button className="btn gray" onClick={() => window.print()}>🖨 Print</button>

        <div className="table-wrap" style={{ marginTop: 16 }}>
          <table className="data">
            <thead><tr><th>Mwanafunzi</th><th>Darasa</th><th>Somo</th><th>Muhula</th><th>Mtihani</th><th>Alama</th><th>Grade</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}><td>{r.student_name}</td><td>{r.class_name}</td><td>{r.subject}</td><td>{r.term}</td><td>{r.exam_type}</td><td>{r.marks}</td><td>{r.grade}</td></tr>
              ))}
            </tbody>
          </table>
          {!rows.length && <p className="empty">Hakuna matokeo kwa vichujio ulivyochagua.</p>}
        </div>
      </div>
    </>
  );
}
