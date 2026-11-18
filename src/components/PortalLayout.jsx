import { useEffect, useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import SchoolBanner from "./SchoolBanner";

// Anwani ya tovuti ya shule (weka kwenye .env: VITE_SITE_URL=https://tovuti-yenu.com)
const SITE = import.meta.env.VITE_SITE_URL || "#";

// Navbar ya tovuti ya shule (inafunguka kwenye tab mpya ili mtumiaji abaki ameingia kwenye mfumo)
const PUBLIC_MENU = [
  { label: "HOME", path: "/" },
  {
    label: "ABOUT",
    children: [
      { label: "SCHOOL PROFILE", path: "/about/profile" },
      { label: "MISSION & VISSION", path: "/about/mission" },
      { label: "OUR SCHOOL HISTORY", path: "/about/history" },
    ],
  },
  {
    // Vipengele vya ndani hapa ni MFANO. Badilisha viwe vya tovuti yenu.
    label: "ADMINISTRATION",
    children: [
      { label: "HEAD OF SCHOOL", path: "/administration/head" },
      { label: "TEACHING STAFF", path: "/administration/teachers" },
      { label: "NON-TEACHING STAFF", path: "/administration/staff" },
    ],
  },
  {
    label: "ACADEMICS",
    children: [
      { label: "SUBJECTS", path: "/academics/subjects" },
      { label: "EXAMINATION RESULTS", path: "/academics/results" },
      { label: "TIMETABLE", path: "/academics/timetable" },
    ],
  },
  {
    label: "OUR SCHOOL",
    children: [
      { label: "FACILITIES", path: "/our-school/facilities" },
      { label: "CLUBS & SPORTS", path: "/our-school/clubs" },
    ],
  },
  {
    label: "STUDENTS",
    children: [
      { label: "STUDENT LIFE", path: "/students/life" },
      { label: "RULES & REGULATIONS", path: "/students/rules" },
    ],
  },
  { label: "GALLERY", path: "/gallery" },
  { label: "CONTACTS", path: "/contacts" },
];

// Menyu za kazi kulingana na role
const MENUS = {
  teacher: [
    { to: "/teacher", label: "Dashboard", end: true },
    { to: "/teacher/students", label: "Wanafunzi" },
    { to: "/teacher/add-results", label: "Weka Matokeo" },
    { to: "/teacher/my-results", label: "Historia" },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", end: true },
    { to: "/admin/teachers", label: "Walimu" },
    { to: "/admin/students", label: "Wanafunzi" },
    { to: "/admin/results", label: "Matokeo" },
    { to: "/admin/reports", label: "Ripoti" },
  ],
};

export default function PortalLayout({ portal }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false); // ☰ ya simu kwa navbar ya tovuti
  const [dd, setDd] = useState(null);       // dropdown iliyofunguliwa (kwa click/simu)

  // Bonyeza nje ya menyu = funga dropdown
  useEffect(() => {
    const close = (e) => { if (!e.target.closest(".has-dropdown")) setDd(null); };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);
  const items = MENUS[user.role] || [];

  return (
    <>
      <SchoolBanner />

      {/* Mstari 1: navbar ya tovuti */}
      <nav className="navbar public">
        <button className="menu-toggle" onClick={() => setOpen(!open)} aria-label="Menyu ya tovuti">
          ☰ <span style={{ fontSize: 14 }}>Tovuti ya Shule</span>
        </button>
        <ul className={open ? "nav-links open" : "nav-links"}>
          {PUBLIC_MENU.map((i) => (
            <li key={i.label} className={i.children ? "has-dropdown" : ""}>
              {i.children ? (
                <>
                  <button type="button" className={dd === i.label ? "dd-btn show" : "dd-btn"}
                          onClick={() => setDd(dd === i.label ? null : i.label)}>
                    {i.label} <span className="caret">⌄</span>
                  </button>
                  <ul className={dd === i.label ? "dropdown show" : "dropdown"}>
                    {i.children.map((c) => (
                      <li key={c.path}>
                        <a href={`${SITE}${c.path}`} target="_blank" rel="noreferrer">{c.label}</a>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <a href={`${SITE}${i.path}`} target="_blank" rel="noreferrer">{i.label}</a>
              )}
            </li>
          ))}
        </ul>
      </nav>

      {/* Mstari 2: upau wa kazi wa mfumo wa matokeo */}
      <div className="workbar">
        <ul className="work-links">
          {items.map((i) => (
            <li key={i.to}>
              <NavLink to={i.to} end={i.end} className={({ isActive }) => (isActive ? "active" : "")}>
                {i.label}
              </NavLink>
            </li>
          ))}
        </ul>
        <div className="work-user">
          <span>👤 {user.name} <small>({portal})</small></span>
          <button className="logout-btn light"
                  onClick={() => { logout(); navigate("/login", { replace: true }); }}>
            Logout
          </button>
        </div>
      </div>

      <main className="dash-body"><Outlet /></main>
    </>
  );
}