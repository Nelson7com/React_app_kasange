import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { MOCK } from "../api/api";
import SchoolBanner from "../components/SchoolBanner";
import PublicNavbar, { SCHOOL_SITE_URL } from "../components/PublicNavbar";
export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const schoolHomeUrl = `${SCHOOL_SITE_URL}/#home`;
  const cameFromSchoolSite = document.referrer
    && new URL(document.referrer).origin === new URL(SCHOOL_SITE_URL).origin;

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

  const handleBack = (event) => {
    if (
      cameFromSchoolSite
      && event.button === 0
      && !event.metaKey
      && !event.ctrlKey
      && !event.shiftKey
      && !event.altKey
    ) {
      event.preventDefault();
      window.history.back();
    }
  };

  return (
    <div className="login-page">
      <div className="SchoolBanner">
        <SchoolBanner />
      </div>
      <PublicNavbar openInNewTab={false} />

      <div className="login-wrap">
        <div className="login-content">
          <a className="login-back" href={schoolHomeUrl} onClick={handleBack}>
            <span aria-hidden="true">←</span>
            Back
          </a>
          <form className="login-form" onSubmit={handleSubmit}>
            <div className="login-lock" aria-hidden="true">
              <svg viewBox="0 0 24 24" fill="none">
                <rect x="4" y="10" width="16" height="11" rx="2" />
                <path d="M8 10V7a4 4 0 0 1 8 0v3" />
              </svg>
            </div>
            <h2>Mfumo wa Matokeo ya Wanafunzi</h2>
            <p className="login-subtitle">Ingia kwa akaunti ya Mwalimu au Admin</p>
            <p className="login-account-note">Akaunti ya kuingia hutolewa na admin wa shule.</p>
            <p className="hint">Tafadhali weka taarifa sahihi, vinginevyo wasiliana na admin</p>

            <div className="login-field">
              <label htmlFor="email">EMAIL</label>
              <div className="login-input-wrap">
                <span aria-hidden="true">@</span>
                <input id="email" type="email" placeholder="enter your email" value={email}
                       onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </div>
            </div>

            <div className="login-field">
              <label htmlFor="password">PASSWORD</label>
              <div className="login-input-wrap">
                <svg className="login-field-icon" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <rect x="4" y="10" width="16" height="11" rx="2" />
                  <path d="M8 10V7a4 4 0 0 1 8 0v3" />
                </svg>
                <input id="password" type={showPassword ? "text" : "password"} placeholder="enter your password" value={password}
                       onChange={(e) => setPassword(e.target.value)} required />
                <button
                  className="password-visibility"
                  type="button"
                  aria-label={showPassword ? "Ficha password" : "Onyesha password"}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? "◉" : "◎"}
                </button>
              </div>
            </div>

            {error && <p className="msg-err" style={{ margin: "12px 0 0" }}>{error}</p>}

            <button className="button" disabled={loading}>
              {loading ? "Inaingia..." : "LOGIN"}
            </button>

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
    </div>
  );
}
