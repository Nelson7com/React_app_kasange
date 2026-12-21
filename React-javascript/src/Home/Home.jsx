import { useState, useEffect } from "react";
import "./Home.css";
import { RESULTS_PORTAL_URL } from "../urls";

import img1 from "../assets/kasange.jpeg";
import img2 from "../assets/Graduation.jpeg";
import img3 from "../assets/michezo.jpeg";
import img4 from "../assets/Agriculture.jpeg";
import img5 from "../assets/form two.jpg";
import img6 from "../assets/form one.jpg";

const images = [
  { src: img1, alt: "Kasange Secondary School environment" },
  { src: img2, alt: "Kasange Secondary School graduation ceremony" },
  { src: img3, alt: "Kasange Secondary School sports activities" },
  { src: img4, alt: "Kasange Secondary School agriculture activities" },
  { src: img5, alt: "Kasange Secondary School Form Two students" },
  { src: img6, alt: "Kasange Secondary School Form One students" },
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