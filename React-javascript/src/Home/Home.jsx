import { useState, useEffect } from "react";
import "./Home.css";
import { RESULTS_PORTAL_URL } from "../urls";

import img1 from "../assets/form one.jpg";
import img2 from "../assets/form two.jpg";
import img3 from "../assets/form four.jpg";
import img4 from "../assets/kasangezi.jpg";

const images = [
  { src: img1, alt: "Students attending a lesson at Kasange Secondary School" },
  { src: img2, alt: "Students learning in a Kasange Secondary School classroom" },
  { src: img3, alt: "Students participating in a school activity" },
  { src: img4, alt: "Kasange Secondary School building" },
];

function Home({ language }) {
  const [activeIndex, setActiveIndex] = useState(0);
  useEffect(() => {
    const timer = setTimeout(() => {
      setActiveIndex((current) => (current + 1) % images.length);
    }, 5000);
    return () => clearTimeout(timer);
  }, [activeIndex]);

  const next = () => {
    setActiveIndex((current) => (current + 1) % images.length);
  };

  const prev = () => {
    setActiveIndex((current) => (current - 1 + images.length) % images.length);
  };

  return (
    <div
      className="book"
      role="region"
      aria-label={language === "sw" ? "Picha za shule" : "School photos"}
      aria-roledescription="carousel"
    >
      <img
        key={activeIndex}
        className="hero-image"
        src={images[activeIndex].src}
        alt={images[activeIndex].alt}
      />
      <div className="caption">
        <h1>{language === "sw" ? "Karibu Kasange Secondary School" : "Welcome to Kasange Secondary School"}</h1>
        <div className="hero-actions">
          <a className="hero-button primary" href="#admissions">
            {language === "sw" ? "MAELEKEZO YA KUJIUNGA" : "JOINING INFORMATION"}
          </a>
          <a className="hero-button secondary" href={RESULTS_PORTAL_URL}>
            {language === "sw" ? "INGIA KWENYE PORTAL" : "RESULTS PORTAL"}
          </a>
        </div>
      </div>
      <button className="arrow left" onClick={prev} aria-label={language === "sw" ? "Nyuma" : "Previous"}>&#10094;</button>
      <button className="arrow right" onClick={next} aria-label={language === "sw" ? "Mbele" : "Next"}>&#10095;</button>
    </div>
  );
}

export default Home;