import { useState, useEffect } from "react";
import "./Home.css";

import img1 from "../assets/form one.jpg";
import img2 from "../assets/form two.jpg";
import img3 from "../assets/form four.jpg";
import img4 from "../assets/kasangezi.jpg";

const images = [img1, img2, img3, img4];

function Home() {
  const total = images.length;
  const [flipped, setFlipped] = useState(0);  
  const [noAnim, setNoAnim] = useState(false); 

  useEffect(() => {
    if (flipped >= total) return;
    const timer = setTimeout(() => setFlipped(flipped + 1), 5000);
    return () => clearTimeout(timer);
  }, [flipped, total]);
  useEffect(() => {
    if (flipped !== total) return;
    const timer = setTimeout(() => {
      setNoAnim(true);
      setFlipped(0);
      setTimeout(() => setNoAnim(false), 50);
    }, 1300);
    return () => clearTimeout(timer);
  }, [flipped, total]);

  const next = () => {
    if (flipped < total) setFlipped(flipped + 1);
  };

  const prev = () => {
    if (flipped > 0) {
      setFlipped(flipped - 1);
    } else {
      setNoAnim(true);
      setFlipped(total);
      setTimeout(() => {
        setNoAnim(false);
        setFlipped(total - 1);
      }, 50);
    }
  };

  return (
    <div className={noAnim ? "book no_anim" : "book"}>
      <div
        className="page base"
        style={{ backgroundImage: `url("${images[0]}")`, zIndex: 0 }}
      />

      {images.map((img, index) => {
        const isFlipped = index < flipped;
        return (
          <div
            key={index}
            className={isFlipped ? "page flipped" : "page"}
            style={{
              backgroundImage: `url("${img}")`,
              zIndex: isFlipped ? total + index : total - index,
            }}
          />
        );
      })}

      <div className="caption">
        <h1>Welcome to Kasange Secondary School</h1>
        
      </div>
      <button className="arrow left" onClick={prev} aria-label="Nyuma">&#10094;</button>
      <button className="arrow right" onClick={next} aria-label="Mbele">&#10095;</button>
    </div>
  );
}

export default Home;