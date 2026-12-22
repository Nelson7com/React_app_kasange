import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import SchoolBanner from "./SchoolBanner";
import PublicNavbar from "./PublicNavbar";

// Menyu za kazi kulingana na role
const MENUS = {
  teacher: [
    { to: "/teacher", label: "Dashboard", icon: "▦", end: true },
    { to: "/teacher/students", label: "Wanafunzi", icon: "♙" },
    { to: "/teacher/add-results", label: "Weka Matokeo", icon: "＋" },
    { to: "/teacher/my-results", label: "Historia", icon: "▤" },
    { to: "/teacher/account", label: "Akaunti", icon: "⚙" },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", icon: "▦", end: true },
    { to: "/admin/teachers", label: "Walimu", icon: "♙" },
    { to: "/admin/students", label: "Wanafunzi", icon: "♧" },
    { to: "/admin/results", label: "Matokeo", icon: "▤" },
    { to: "/admin/academics", label: "Madarasa na Masomo", icon: "▣" },
    { to: "/admin/reports", label: "Ripoti", icon: "▥" },
    { to: "/admin/account", label: "Akaunti", icon: "⚙" },
  ],
};

export default function PortalLayout({ portal }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const items = MENUS[user.role] || [];
  const [menuOpen, setMenuOpen] = useState(false);
  const [offline, setOffline] = useState(navigator.onLine === false);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline = () => setOffline(false);
    window.addEventListener("offline", goOffline);
    window.addEventListener("online", goOnline);
    return () => {
      window.removeEventListener("offline", goOffline);
      window.removeEventListener("online", goOnline);
    };
  }, []);

  return (
    <>
      <SchoolBanner />
      <PublicNavbar />
      {offline && (
        <div role="status" style={{ padding: "8px 16px", background: "#fff3cd", textAlign: "center" }}>
          Unaendeshwa bila mtandao. Data iliyohifadhiwa inaweza kutumika; mabadiliko yata-sync mtandao ukirudi.
        </div>
      )}

      <div className="portal-shell">
        <aside className="portal-sidebar">
          <div className="portal-sidebar-heading">
            <span className="portal-brand-mark" aria-hidden="true">K</span>
            <div className="portal-brand-copy">
              <strong>Kasange</strong>
              <small>{portal}</small>
            </div>
            <button
              className="portal-menu-toggle"
              type="button"
              aria-expanded={menuOpen}
              aria-controls="portal-sidebar-content"
              onClick={() => setMenuOpen((open) => !open)}
            >
              <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
              <span>{menuOpen ? "Funga menyu" : "Menyu"}</span>
            </button>
          </div>

          <div
            className={`portal-sidebar-content${menuOpen ? " is-open" : ""}`}
            id="portal-sidebar-content"
          >
            <nav className="portal-sidebar-nav" aria-label={`Menyu ya ${user.role}`}>
              <p className="portal-nav-label">MENYU KUU</p>
              {items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => `portal-nav-link${isActive ? " active" : ""}`}
                >
                  <span className="portal-nav-icon" aria-hidden="true">{item.icon}</span>
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </nav>

            <div className="portal-sidebar-user">
              <div className="portal-user-details">
                <span className="portal-user-avatar" aria-hidden="true">👤</span>
                <span className="portal-user-copy">
                  <strong>{user.name}</strong>
                  <small>{portal}</small>
                </span>
              </div>
              <button
                className="portal-logout"
                onClick={() => { logout(); navigate("/login", { replace: true }); }}
              >
                Toka
              </button>
            </div>
          </div>
        </aside>

        <main className="portal-main">
          <div className="dash-body"><Outlet /></div>
        </main>
      </div>
    </>
  );
}