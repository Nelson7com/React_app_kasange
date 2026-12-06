import { useEffect, useState } from 'react'
import kasangeziIMG from './assets/kasangezi.jpg'
import formTwoIMG from './assets/form two.jpg'
import { RESULTS_PORTAL_URL } from './urls'

function Header({ language, onLanguageChange }) {
  const text = language === "sw" ? {
    home: "NYUMBANI",
    about: "KUHUSU",
    schoolProfile: "WASIFU WA SHULE",
    administration: "UTAWALA",
    staffStatistics: "TAKWIMU ZA WAFANYAKAZI",
    contactSchool: "WASILIANA NA SHULE",
    academics: "MASOMO",
    subjects: "MASOMO",
    examResults: "MATOKEO YA MITIHANI",
    school: "SHULE YETU",
    schoolLife: "MAISHA NA MIUNDOMBINU YA SHULE",
    students: "WANAFUNZI",
    studentLife: "MAISHA YA WANAFUNZI",
    gallery: "PICHA",
    contacts: "MAWASILIANO",
    signIn: "INGIA",
    language: "Lugha",
    openMenu: "Fungua menyu",
    closeMenu: "Funga menyu",
    mainNavigation: "Menyu kuu",
    expand: "Fungua menyu ndogo",
    collapse: "Funga menyu ndogo",
  } : {
    home: "HOME",
    about: "ABOUT",
    schoolProfile: "SCHOOL PROFILE",
    administration: "ADMINISTRATION",
    staffStatistics: "STAFF STATISTICS",
    contactSchool: "CONTACT SCHOOL",
    academics: "ACADEMICS",
    subjects: "SUBJECTS",
    examResults: "EXAMINATION RESULTS",
    school: "OUR SCHOOL",
    schoolLife: "SCHOOL LIFE AND FACILITIES",
    students: "STUDENTS",
    studentLife: "STUDENT LIFE",
    gallery: "GALLERY",
    contacts: "CONTACTS",
    signIn: "SIGN IN",
    language: "Language",
    openMenu: "Open navigation menu",
    closeMenu: "Close navigation menu",
    mainNavigation: "Main navigation",
    expand: "Expand submenu",
    collapse: "Collapse submenu",
  }
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const [expandedDropdown, setExpandedDropdown] = useState(null)

  const closeMenu = () => {
    setIsMenuOpen(false)
    setExpandedDropdown(null)
  }

  const toggleDropdown = (id) => {
    setExpandedDropdown((current) => current === id ? null : id)
  }

  useEffect(() => {
    const closeDropdown = (event) => {
      if (event.target instanceof Element && !event.target.closest('.nav_bar .dropdown')) {
        setExpandedDropdown(null)
      }
    }

    document.addEventListener('pointerdown', closeDropdown)
    return () => document.removeEventListener('pointerdown', closeDropdown)
  }, [])

  const navigationItems = [
    { id: 'home', label: text.home, href: '#home' },
    {
      id: 'about',
      label: text.about,
      children: [{ label: text.schoolProfile, href: '#about' }],
    },
    {
      id: 'administration',
      label: text.administration,
      children: [
        { label: text.staffStatistics, href: '#staff' },
        { label: text.contactSchool, href: '#contact' },
      ],
    },
    {
      id: 'academics',
      label: text.academics,
      children: [
        { label: text.subjects, href: '#subjects' },
        { label: text.examResults, href: RESULTS_PORTAL_URL },
      ],
    },
    {
      id: 'school',
      label: text.school,
      children: [{ label: text.schoolLife, href: '#gallery' }],
    },
    {
      id: 'students',
      label: text.students,
      children: [{ label: text.studentLife, href: '#gallery' }],
    },
    { id: 'gallery', label: text.gallery, href: '#gallery' },
    { id: 'contacts', label: text.contacts, href: '#contact' },
  ]

  return (
    <header className="school-site-header" id="home">
      <div className="Heading">
        <img src={kasangeziIMG} alt="Majengo ya Kasange Secondary School" className="logo" />

        <div className="title">
          <h1>KASANGE SECONDARY SCHOOL</h1>
          <p>P.O BOX 195, KASULU - KIGOMA.</p>
        </div>

        <img src={formTwoIMG} alt="Wanafunzi darasani" className="logo" />
      </div>

      {isMenuOpen && (
        <div className="mobile_menu_overlay" onClick={closeMenu}>
          <button
            className="mobile_menu_close"
            type="button"
            aria-label={text.closeMenu}
            onClick={closeMenu}
          >
            ×
          </button>
        </div>
      )}

      <nav
        className={`nav_bar ${isMenuOpen ? 'is_open' : ''}`}
        aria-label={text.mainNavigation}
      >
        <div className="mobile_nav_toolbar">
          <button
            className="mobile_menu_toggle"
            type="button"
            aria-label={isMenuOpen ? text.closeMenu : text.openMenu}
            aria-expanded={isMenuOpen}
            onClick={() => isMenuOpen ? closeMenu() : setIsMenuOpen(true)}
          >
            <span></span>
            <span></span>
            <span></span>
          </button>
          <select
            className="language mobile_language"
            aria-label={text.language}
            value={language}
            onChange={(event) => onLanguageChange(event.target.value)}
          >
            <option value="en">EN</option>
            <option value="sw">SW</option>
          </select>
          <a className="header-sign-in mobile_sign_in" href={RESULTS_PORTAL_URL}>
            {text.signIn}
          </a>
        </div>

        <ul>
          {navigationItems.map((item) => (
            <li
              key={item.id}
              className={item.children
                ? `dropdown ${expandedDropdown === item.id ? 'is_expanded' : ''}`
                : ''}
            >
              {item.children ? (
                <>
                  <button
                    className="nav-dropdown-toggle"
                    type="button"
                    aria-expanded={expandedDropdown === item.id}
                    aria-label={`${expandedDropdown === item.id ? text.collapse : text.expand}: ${item.label}`}
                    aria-controls={`nav-${item.id}-menu`}
                    onClick={() => toggleDropdown(item.id)}
                  >
                    {item.label}
                    <span className="nav-caret" aria-hidden="true">⌄</span>
                  </button>
                  <ul className="dropdown_menu" id={`nav-${item.id}-menu`}>
                    {item.children.map((child) => (
                      <li key={child.href}>
                        <a href={child.href} onClick={closeMenu}>{child.label}</a>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <a href={item.href} onClick={closeMenu}>{item.label}</a>
              )}
            </li>
          ))}
          <li className="desktop-language">
            <select
              className="language"
              aria-label={text.language}
              value={language}
              onChange={(event) => onLanguageChange(event.target.value)}
            >
              <option value="en">ENGLISH</option>
              <option value="sw">KISWAHILI</option>
            </select>
          </li>
          <li className="desktop-sign-in">
            <a className="header-sign-in" href={RESULTS_PORTAL_URL}>{text.signIn}</a>
          </li>
        </ul>
      </nav>
    </header>
  )
}

export default Header
