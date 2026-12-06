import { Link } from "react-router-dom";

export function PageHeader({ title, back }) {
  return (
    <div className="page-head">
      {back && <Link to={back} className="back-link">← Rudi Dashboard</Link>}
      <h2>{title}</h2>
    </div>
  );
}

export function Msg({ msg }) {
  if (!msg?.text) return null;
  return <span className={msg.ok ? "msg-ok" : "msg-err"}>{msg.text}</span>;
}

export function StatusBadge({ status }) {
  const label = { submitted: "Imetumwa", approved: "Imeidhinishwa", rejected: "Imekataliwa" }[status] || status;
  return <span className={`badge ${status}`}>{label}</span>;
}

export function Stat({ label, value, tone }) {
  return (
    <div className={`stat ${tone || ""}`}>
      <div className="num">{value ?? "–"}</div>
      <div className="lbl">{label}</div>
    </div>
  );
}
