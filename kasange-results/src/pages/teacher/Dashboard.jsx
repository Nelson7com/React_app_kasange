import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/api";
import { useAuth } from "../../context/AuthContext";
import { Msg, Stat } from "../../components/ui";

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [error, setError] = useState("");
  const [classes, setClasses] = useState(null);
  const [classesError, setClassesError] = useState("");

  useEffect(() => {
    let active = true;
    api("/teacher/stats")
      .then((data) => {
        if (active) setStats(data);
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    api("/classes")
      .then((data) => {
        if (active) setClasses(data);
      })
      .catch((err) => {
        if (active) setClassesError(err.message);
      });
    return () => { active = false; };
  }, []);

  return (
    <>
      <h2>Karibu, {user.name} 👋</h2>
      <p>Chagua unachotaka kufanya:</p>
      {error && <Msg msg={{ text: error, ok: false }} />}

      <div className="stats">
        <Stat label="Wanafunzi wangu" value={stats?.students} />
        <Stat label="Matokeo niliyotuma" value={stats?.results} />
        <Stat label="Yanayosubiri idhini" value={stats?.pending} tone="warn" />
        <Stat label="Yaliyoidhinishwa" value={stats?.approved} tone="ok" />
        {stats?.rejected > 0 && <Stat label="Yaliyokataliwa (rekebisha)" value={stats.rejected} tone="bad" />}
      </div>

      <section className="panel teacher-classes" aria-labelledby="teacher-classes-title">
        <div className="teacher-classes-heading">
          <h3 id="teacher-classes-title">Madarasa ya Shule</h3>
          {classes && <span>{classes.length}</span>}
        </div>
        {classesError && <Msg msg={{ text: classesError, ok: false }} />}
        {!classes && !classesError && <p role="status">Inapakia madarasa...</p>}
        {classes?.length > 0 && (
          <ul className="teacher-class-list">
            {classes.map((schoolClass) => <li key={schoolClass.id}>{schoolClass.name}</li>)}
          </ul>
        )}
        {classes?.length === 0 && <p className="empty">Hakuna madarasa yaliyowekwa bado.</p>}
      </section>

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
