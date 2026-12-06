import kasangezi from "../image/kasangezi.jpg";
import formTwo from "../image/form two.jpg";

export default function SchoolBanner() {
  return (
    <div className="school-banner">
      <img src={kasangezi} alt="Majengo ya Kasange Secondary School" className="banner-img" />
      <div className="banner-text">
        <h1>KASANGE SECONDARY SCHOOL</h1>
        <p>P.O BOX 195, KASULU - KIGOMA.</p>
      </div>
      <img src={formTwo} alt="Wanafunzi darasani" className="banner-img" />
    </div>
  );
}