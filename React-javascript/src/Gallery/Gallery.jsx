

import "./Gallery.css";
import classroom from "../assets/form one.jpg";
import agriculture from "../assets/Agriculture.jpeg";
import library from "../assets/Library.jpeg";
import graduation from "../assets/Graduation.jpeg";
import sports from "../assets/michezo.jpeg";
import celebrations from "../assets/sherehe.jpeg";
import girls from "../assets/girls.jpeg";
import events from "../assets/Events.jpeg";
import garden from "../assets/Garden.jpeg";
import studentLife from "../assets/images (7).jpeg";

const cards = [
  { img: classroom, title: { sw: "Darasa la Kufundishia", en: "Teaching Classroom" }, text: { sw: "Mazingira ya darasa yaliyotengewa kujifunzia na kufundishia.", en: "A classroom environment dedicated to teaching and learning." } },
  { img: agriculture, title: { sw: "Kilimo na Mazoezi ya Vitendo", en: "Agriculture and Practical Skills" }, text: { sw: "Shughuli za kilimo na mafunzo ya vitendo shuleni.", en: "Agricultural activities and practical skills learning at school." } },
  { img: library, title: { sw: "Maktaba", en: "Library" }, text: { sw: "Nafasi ya kusoma na kufanya utafiti.", en: "A space for reading and research." } },
  { img: graduation, title: { sw: "Mahafali", en: "Graduation" }, text: { sw: "Sherehe za kumaliza na kutunukiwa wanafunzi.", en: "Student completion and graduation celebrations." } },
  { img: sports, title: { sw: "Michezo na Usawa wa Mwili", en: "Sports and Physical Wellbeing" }, text: { sw: "Wanafunzi wakishiriki katika michezo na shughuli za mwili.", en: "Students participating in sports and physical activities." } },
  { img: celebrations, title: { sw: "Sherehe za Shule", en: "School Celebrations" }, text: { sw: "Matukio na sherehe zinazokuza maisha ya shule.", en: "Events and celebrations that enrich school life." } },
  { img: girls, title: { sw: "Ushirikiano wa Wanafunzi", en: "Student Fellowship" }, text: { sw: "Wanafunzi wakishirikiana na kushiriki katika maisha ya shule.", en: "Students collaborating and participating in school life." } },
  { img: events, title: { sw: "Matukio na Shughuli za Shule", en: "School Events and Activities" }, text: { sw: "Matukio rasmi na shughuli za pamoja shuleni.", en: "Official events and shared activities at school." } },
  { img: garden, title: { sw: "Bustani ya Kujifunzia", en: "Learning Garden" }, text: { sw: "Mazingira ya bustani yanayotumika katika kujifunzia.", en: "Garden surroundings used for learning activities." } },
  { img: studentLife, title: { sw: "Maisha ya Kila Siku ya Shule", en: "Everyday School Life" }, text: { sw: "Wanafunzi katika shughuli na maisha ya kila siku ya shule.", en: "Students in the everyday activities of school life." } },
];

function Gallery({ language }) {
  const swahili = language === "sw";

  return (
    <section className="gallery" id="gallery">
      <h2 className="gallery_title">{swahili ? "Maisha ya Shule" : "School Life"}</h2>

      <div className="gallery_grid">
        {cards.map((card, index) => (
          <div className="card" key={index}>
            <div className="card_img">
              <img src={card.img} alt={card.title[language]} loading="lazy" decoding="async" />
            </div>
            <div className="card_body">
              <h3>{card.title[language]}</h3>
              <p>{card.text[language]}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

export default Gallery;