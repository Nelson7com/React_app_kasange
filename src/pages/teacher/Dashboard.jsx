import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import { Stat } from "../../components/ui";

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);

  useEffect(() => {
    api("/teacher/stats").then(setStats).catch(() => {});
  }, []);

  return (
    <>
      <h2>Karibu, {user.name} 👋</h2>
      <p>Chagua unachotaka kufanya:</p>

      <div className="stats">
        <Stat label="Wanafunzi wangu" value={stats?.students} />
        <Stat label="Matokeo niliyotuma" value={stats?.results} />
        <Stat label="Yanayosubiri idhini" value={stats?.pending} tone="warn" />
        <Stat label="Yaliyoidhinishwa" value={stats?.approved} tone="ok" />
        {stats?.rejected > 0 && <Stat label="Yaliyokataliwa (rekebisha)" value={stats.rejected} tone="bad" />}
      </div>

      <div className="cards">
        <Link to="/teacher/students" className="card">
          <div className="icon">👨‍🎓</div>
          <h3>Unda Wanafunzi</h3>
          <p>Ongeza na uone wanafunzi wako</p>
        </Link>
        <Link to="/teacher/add-results" className="card">
          <div className="icon">📝</div>
          <h3>Weka Matokeo</h3>
          <p>Ingiza alama za wanafunzi</p>
        </Link>
        <Link to="/teacher/my-results" className="card">
          <div className="icon">📚</div>
          <h3>Historia ya Matokeo</h3>
          <p>Angalia, hariri au futa matokeo uliyotuma</p>
        </Link>
      </div>
    </>
  );
}
