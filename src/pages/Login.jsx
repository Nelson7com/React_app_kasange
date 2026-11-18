import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MOCK } from "../api/api";
import SchoolBanner from "../components/SchoolBanner";
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, login } = useAuth();
  const navigate = useNavigate();

  // Amesha-login: mpeleke kwenye dashboard yake
  if (user) return <Navigate to={user.role === "admin" ? "/admin" : "/teacher"} replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const role = await login(email, password);
      navigate(role === "admin" ? "/admin" : "/teacher", { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    
    <div className="login-page">
      <div className="SchoolBanner">
        <SchoolBanner></SchoolBanner>
      </div>

      <div className="login-wrap">
        <form className="login-form" onSubmit={handleSubmit}>
          <h2>Login</h2>
          <p className="hint">Tafadhali weka taarifa sahihi, vinginevyo wasiliana na admin</p>

          <label htmlFor="email">EMAIL</label>
          <input id="email" type="email" placeholder="enter your email" value={email}
                 onChange={(e) => setEmail(e.target.value)} required autoFocus />

          <label htmlFor="password">PASSWORD</label>
          <input id="password" type="password" placeholder="enter your password" value={password}
                 onChange={(e) => setPassword(e.target.value)} required />

          {error && <p className="msg-err" style={{ margin: "12px 0 0" }}>{error}</p>}

          <button className="button" disabled={loading}>{loading ? "Inaingia..." : "LOGIN"}</button>

          <p className="foot">Hakuna Forgot Password. Wasiliana na Admin.</p>

          {MOCK && (
            <div className="demo-box">
              <b>Hali ya majaribio</b><br />
              Admin: admin@shule.com / admin123<br />
              Mwalimu: mwalimu@shule.com / mwalimu123
            </div>
          )}
        </form>
      </div>
    </div>
  );
}
