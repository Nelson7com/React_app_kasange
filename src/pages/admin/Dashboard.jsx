import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/api";
import { Stat } from "../../components/ui";

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  useEffect(() => { api("/admin/stats").then(setStats).catch(() => {}); }, []);

  return (
    <>
      <h2>Admin Dashboard</h2>

      <div className="stats">
        <Stat label="Walimu" value={stats?.teachers} />
        <Stat label="Wanafunzi" value={stats?.students} />
        <Stat label="Matokeo yote" value={stats?.results} />
        <Stat label="Yanayosubiri idhini" value={stats?.pending} tone="warn" />
      </div>

      <div className="cards">
        <Link to="/admin/teachers" className="card">
          <div className="icon">👩‍🏫</div><h3>Walimu</h3><p>Unda akaunti na usimamie walimu</p>
        </Link>
        <Link to="/admin/students" className="card">
          <div className="icon">👨‍🎓</div><h3>Wanafunzi</h3><p>Angalia wanafunzi wote</p>
        </Link>
        <Link to="/admin/results" className="card">
          <div className="icon">📊</div><h3>Matokeo Yote</h3><p>Angalia, idhinisha au kataa matokeo</p>
        </Link>
        <Link to="/admin/reports" className="card">
          <div className="icon">🖨️</div><h3>Ripoti</h3><p>Pakua matokeo (Excel/CSV) au print</p>
        </Link>
      </div>
    </>
  );
}
