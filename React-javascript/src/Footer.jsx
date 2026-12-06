import "./Footer.css";
import { RESULTS_PORTAL_URL } from "./urls";

function Footer({ language }) {
  const text = language === "sw" ? {
    schoolInfo: "TAARIFA ZA SHULE",
    about: "Kuhusu shule",
    joining: "Maelekezo ya kujiunga",
    staff: "Takwimu za walimu",
    subjects: "Masomo",
    schoolLife: "Maisha ya shule",
    announcements: "Matangazo ya shule",
    resultsContact: "MATOKEO NA MAWASILIANO",
    portal: "Ingia kwenye mfumo wa matokeo",
    necta: "Matokeo ya NECTA",
    contact: "Wasiliana nasi",
    rights: "Haki zote zimehifadhiwa.",
  } : {
    schoolInfo: "SCHOOL INFORMATION",
    about: "About the school",
    joining: "Joining information",
    staff: "Staff statistics",
    subjects: "Subjects",
    schoolLife: "School life",
    announcements: "School announcements",
    resultsContact: "RESULTS AND CONTACT",
    portal: "Sign in to the results portal",
    necta: "NECTA results",
    contact: "Contact us",
    rights: "All rights reserved.",
  };

  return (
    <footer className="footer" id="contact">
      <div className="footer_top">
        <div className="footer_section about">
          <h2 className="footer_logo">KASANGE SECONDARY SCHOOL</h2>
          <p>
            P.O. BOX 195, KASULU - KIGOMA.
          </p>
        </div>

        <div className="footer_section">
          <h4>{text.schoolInfo}</h4>
          <ul>
            <li><a href="#about">{text.about}</a></li>
            <li><a href="#admissions">{text.joining}</a></li>
            <li><a href="#staff">{text.staff}</a></li>
            <li><a href="#subjects">{text.subjects}</a></li>
            <li><a href="#gallery">{text.schoolLife}</a></li>
            <li><a href="#announcements">{text.announcements}</a></li>
          </ul>
        </div>

        <div className="footer_section">
          <h4>{text.resultsContact}</h4>
          <ul>
            <li><a href={RESULTS_PORTAL_URL}>{text.portal}</a></li>
            <li><a href="https://matokeo.necta.go.tz/" target="_blank" rel="noreferrer">{text.necta}</a></li>
            <li><a href="tel:+255765812268">+255 765 812 268</a></li>
            <li><a href="tel:+255765812268">+255 765 812 268</a></li>
          </ul>
        </div>
      </div>

      <div className="footer_bottom">
        <div className="footer_links">
          <span>© {new Date().getFullYear()} Kasange Secondary School. {text.rights}</span>
          <a href="#contact">{text.contact}</a>
        </div>
        <span>P.O. BOX 195, KASULU - KIGOMA.</span>
      </div>
    </footer>
  );
}

export default Footer;