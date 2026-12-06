import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api } from "../api/api";
import { useAuth } from "../context/AuthContext";
import { Msg, PageHeader } from "../components/ui";
import { passwordError } from "../utils";

export default function AccountSettings() {
  const { user, passwordChanged, replaceToken } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ old_password: "", new_password: "", confirm_password: "" });
  const [msg, setMsg] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setMsg(null);
    if (form.new_password !== form.confirm_password) {
      setMsg({ text: "Password mpya na uthibitisho havifanani", ok: false });
      return;
    }
    const passwordProblem = passwordError(form.new_password);
    if (passwordProblem) {
      setMsg({ text: passwordProblem, ok: false });
      return;
    }
    setSaving(true);
    try {
      const response = await api("/auth/change-password", {
        method: "POST",
        body: JSON.stringify({
          old_password: form.old_password,
          new_password: form.new_password,
        }),
      });
      if (response?.access_token) replaceToken(response.access_token, response.refresh_token);
      passwordChanged();
      setForm({ old_password: "", new_password: "", confirm_password: "" });
      setMsg({ text: "Password imebadilishwa kwa mafanikio", ok: true });
      if (user?.role === "teacher") {
        window.setTimeout(() => navigate("/teacher", { replace: true }), 600);
      }
    } catch (error) {
      setMsg({ text: error.message, ok: false });
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <PageHeader title="Mipangilio ya Akaunti" back={user?.role === "teacher" ? "/teacher" : "/admin"} />
      {user?.mustChangePassword && (
        <div className="password-warning" role="alert">
          Lazima ubadilishe password ya awali kabla ya kutumia mfumo.
        </div>
      )}
      <form className="panel account-panel" onSubmit={submit}>
        <h3>Badilisha Password</h3>
        <label htmlFor="old-password">Password ya zamani</label>
        <input
          id="old-password"
          type="password"
          autoComplete="current-password"
          value={form.old_password}
          required
          onChange={(event) => setForm({ ...form, old_password: event.target.value })}
        />
        <label htmlFor="new-password">Password mpya</label>
        <input
          id="new-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={form.new_password}
          required
          onChange={(event) => setForm({ ...form, new_password: event.target.value })}
        />
        <label htmlFor="confirm-password">Rudia password mpya</label>
        <input
          id="confirm-password"
          type="password"
          autoComplete="new-password"
          minLength={8}
          maxLength={72}
          value={form.confirm_password}
          required
          onChange={(event) => setForm({ ...form, confirm_password: event.target.value })}
        />
        <p className="field-help">Tumia herufi angalau 8, na usirejee password ya zamani.</p>
        <button className="btn" disabled={saving}>{saving ? "Inabadilisha..." : "Badilisha Password"}</button>
        <Msg msg={msg} />
      </form>
    </>
  );
}
