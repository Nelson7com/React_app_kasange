import { useEffect, useState } from "react";

const defaultSiteUrl = import.meta.env.DEV
  ? `${window.location.protocol}//${window.location.hostname}:5173`
  : "https://kasange.ac.tz";

export const SCHOOL_SITE_URL = (
  import.meta.env.VITE_SITE_URL || defaultSiteUrl
).replace(/\/+$/, "");

const RESULTS_PORTAL_URL = import.meta.env.VITE_RESULTS_URL || "http://127.0.0.1:5174/login";

const PUBLIC_MENU = [
  { label: "HOME", path: "/#home" },
  {
    label: "ABOUT",
    children: [{ label: "SCHOOL PROFILE", path: "/#about" }],
  },
  {
    label: "ADMINISTRATION",
    children: [
      { label: "STAFF STATISTICS", path: "/#staff" },
      { label: "CONTACT SCHOOL", path: "/#contact" },
    ],
  },
  {
    label: "ACADEMICS",
    children: [
      { label: "SUBJECTS", path: "/#subjects" },
      { label: "EXAMINATION RESULTS", href: RESULTS_PORTAL_URL },
    ],
  },
  {
    label: "OUR SCHOOL",
    children: [{ label: "SCHOOL LIFE AND FACILITIES", path: "/#gallery" }],
  },
  {
    label: "STUDENTS",
    children: [{ label: "STUDENT LIFE", path: "/#gallery" }],
  },
  { label: "GALLERY", path: "/#gallery" },
  { label: "CONTACTS", path: "/#contact" },
];

export default function PublicNavbar({ openInNewTab = true }) {
  const [open, setOpen] = useState(false);
  const [dropdown, setDropdown] = useState(null);

  useEffect(() => {
    const close = (event) => {
      if (!event.target.closest(".has-dropdown")) setDropdown(null);
    };
    document.addEventListener("click", close);
    return () => document.removeEventListener("click", close);
  }, []);

  const linkTarget = openInNewTab ? "_blank" : undefined;
  const linkRel = openInNewTab ? "noreferrer" : undefined;

  return (
    <nav className="navbar public" aria-label="Menyu kuu ya tovuti">
      <button
        className="menu-toggle"
        type="button"
        aria-expanded={open}
        aria-label="Menyu ya tovuti"
        onClick={() => setOpen(!open)}
      >
        ☰ <span style={{ fontSize: 14 }}>Tovuti ya Shule</span>
      </button>
      <ul className={open ? "nav-links open" : "nav-links"}>
        {PUBLIC_MENU.map((item) => (
          <li key={item.label} className={item.children ? "has-dropdown" : ""}>
            {item.children ? (
              <>
                <button
                  type="button"
                  className={dropdown === item.label ? "dd-btn show" : "dd-btn"}
                  aria-expanded={dropdown === item.label}
                  onClick={() => setDropdown(dropdown === item.label ? null : item.label)}
                >
                  {item.label} <span className="caret">⌄</span>
                </button>
                <ul className={dropdown === item.label ? "dropdown show" : "dropdown"}>
                  {item.children.map((child) => (
                    <li key={child.path || child.href}>
                      <a
                        href={child.href || `${SCHOOL_SITE_URL}${child.path}`}
                        target={linkTarget}
                        rel={linkRel}
                        onClick={() => setOpen(false)}
                      >
                        {child.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <a
                href={`${SCHOOL_SITE_URL}${item.path}`}
                target={linkTarget}
                rel={linkRel}
                onClick={() => setOpen(false)}
              >
                {item.label}
              </a>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}
