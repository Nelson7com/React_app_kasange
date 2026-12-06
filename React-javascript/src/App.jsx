import { useEffect, useState } from "react"
import Header from "./Header"
import Footer from "./Footer"
import BookSlider from "./Home/Home"
import Stastics from "./stastic/stastic"
import Gallery from "./Gallery/Gallery"

function App() {
  const [language, setLanguage] = useState(() => (
    localStorage.getItem("public-site-language") === "sw" ? "sw" : "en"
  ))

  useEffect(() => {
    localStorage.setItem("public-site-language", language)
    document.documentElement.lang = language
  }, [language])

  return(
     <>
     <Header language={language} onLanguageChange={setLanguage}/>
     <main>
       <BookSlider language={language} />
       <section id="about" className="school-profile" aria-labelledby="school-profile-title">
         <h2 id="school-profile-title">
           {language === "sw" ? "KUHUSU KASANGE SECONDARY SCHOOL" : "ABOUT KASANGE SECONDARY SCHOOL"}
         </h2>
         <p>
           {language === "sw"
             ? "Kasange Secondary School ipo Kasulu, Kigoma. Pata taarifa kuhusu shule, masomo yanayofundishwa na maisha ya wanafunzi."
             : "Kasange Secondary School is in Kasulu, Kigoma. Explore school information, subjects offered and student life."}
         </p>
         <div className="profile-actions">
           <a className="profile-button primary" href="#admissions">
             {language === "sw" ? "MAELEKEZO YA KUJIUNGA" : "JOINING INFORMATION"}
           </a>
           <a className="profile-button secondary" href="#subjects">
             {language === "sw" ? "ANGALIA MASOMO" : "EXPLORE SUBJECTS"}
           </a>
         </div>
         <p className="school-address">P.O. BOX 195, KASULU - KIGOMA.</p>
       </section>
       <section id="admissions" className="admissions" aria-labelledby="admissions-title">
         <h2 id="admissions-title">
           {language === "sw" ? "MAELEKEZO YA KUJIUNGA" : "JOINING INFORMATION"}
         </h2>
         <p>
           {language === "sw"
             ? "Kwa maelekezo ya kujiunga na taarifa zaidi, wasiliana na shule kwa simu."
             : "For joining instructions and more information, contact the school by phone."}
         </p>
         <div className="profile-actions">
           <a className="profile-button primary" href="tel:+255765812268">+255 765 812 268</a>
           <a className="profile-button secondary" href="tel:+255765812268">+255 765 812 268</a>
         </div>
       </section>
       <section
         id="announcements"
         className="announcements"
         aria-labelledby="announcements-title"
       >
         <div className="announcements-heading">
           <span className="announcements-mark" aria-hidden="true">i</span>
           <div>
             <p className="announcements-eyebrow">
               {language === "sw" ? "TAARIFA RASMI" : "OFFICIAL UPDATES"}
             </p>
             <h2 id="announcements-title">
               {language === "sw" ? "Matangazo ya Shule" : "School Announcements"}
             </h2>
           </div>
         </div>
         <p className="announcements-empty">
           {language === "sw"
             ? "Hakuna matangazo mapya kwa sasa. Taarifa rasmi zitawekwa hapa."
             : "There are no new announcements right now. Official updates will appear here."}
         </p>
       </section>
       <Stastics language={language} />
       <Gallery language={language} />
     </main>
     
     <Footer language={language} />
     </>
  )
}
export default App
