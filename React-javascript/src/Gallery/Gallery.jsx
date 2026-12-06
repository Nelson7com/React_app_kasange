

import "./Gallery.css";
import pic1 from "../assets/kasangezi.jpg";
import pic2 from "../assets/form four.jpg";
import pic3 from "../assets/form four.jpg";
import pic4 from "../assets/form two.jpg";
import pic5 from "../assets/form one.jpg";
import pic6 from "../assets/kasangezi.jpg";
import pic7 from "../assets/form one.jpg";
import pic8 from "../assets/form two.jpg";

const cards = [
  { img: pic1, title: { sw: "Majengo ya Shule", en: "School Grounds" }, text: { sw: "Picha ya majengo ya Kasange Secondary School iliyopo Kasulu, Kigoma.", en: "A view of Kasange Secondary School in Kasulu, Kigoma." } },
  { img: pic2, title: { sw: "Shughuli za Wanafunzi", en: "Student Activities" }, text: { sw: "Wanafunzi hushiriki shughuli mbalimbali za shule.", en: "Students take part in different school activities." } },
  { img: pic3, title: { sw: "Sanaa na Utamaduni", en: "Arts and Culture" }, text: { sw: "Shughuli za pamoja hutoa nafasi ya kuonyesha vipaji na ubunifu.", en: "Group activities give students a chance to share their talents and creativity." } },
  { img: pic4, title: { sw: "Kujifunza Darasani", en: "Classroom Learning" }, text: { sw: "Wanafunzi wakijifunza pamoja darasani.", en: "Students learning together in class." } },
  { img: pic5, title: { sw: "Kufundisha na Kujifunza", en: "Teaching and Learning" }, text: { sw: "Mwalimu na wanafunzi wakishiriki katika somo darasani.", en: "A teacher and students taking part in a classroom lesson." } },
  { img: pic6, title: { sw: "Mazingira ya Shule", en: "School Environment" }, text: { sw: "Majengo ya shule ni sehemu ya mazingira ya kujifunzia.", en: "The school buildings are part of the learning environment." } },
  { img: pic7, title: { sw: "Maisha ya Darasani", en: "Classroom Life" }, text: { sw: "Wanafunzi wakishiriki katika maisha ya kila siku ya darasani.", en: "Students taking part in everyday classroom life." } },
  { img: pic8, title: { sw: "Wanafunzi Shuleni", en: "Students at School" }, text: { sw: "Picha ya wanafunzi wakiwa katika mazingira ya shule.", en: "Students pictured in a school setting." } },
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