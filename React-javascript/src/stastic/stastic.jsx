
import { useEffect, useState } from "react";
import "./stastic.css"

const API_URL = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const subjectTranslations = {
    Mathematics: "Hisabati",
    English: "Kiingereza",
    Biology: "Biolojia",
    Computer: "Kompyuta",
    Physics: "Fizikia",
    Chemistry: "Kemia",
    Geography: "Jiografia",
    Others: "Masomo mengine",
};

function Stastics({ language }){
    const [academics, setAcademics] = useState(() => {
        try {
            const cached = localStorage.getItem("kasange-public-academics");
            return cached ? JSON.parse(cached) : null;
        } catch {
            return null;
        }
    });
    const [hasError, setHasError] = useState(false);
    const swahili = language === "sw";

    useEffect(() => {
        const controller = new AbortController();
        fetch(`${API_URL}/public/academics`, { signal: controller.signal })
            .then((response) => {
                if (!response.ok) throw new Error("Unable to load public academics");
                return response.json();
            })
            .then((value) => {
                setAcademics(value);
                try {
                    localStorage.setItem("kasange-public-academics", JSON.stringify(value));
                } catch {
                    // Storage can be unavailable in privacy mode.
                }
            })
            .catch((requestError) => {
                if (requestError.name !== "AbortError") {
                    let cached = false;
                    try {
                        cached = Boolean(localStorage.getItem("kasange-public-academics"));
                    } catch {
                        // Storage can be unavailable in privacy mode.
                    }
                    setHasError(!cached);
                }
            });
        return () => controller.abort();
    }, []);

    const error = hasError
        ? swahili ? "Taarifa za shule hazijapatikana kwa sasa." : "School information is currently unavailable."
        : "";

return (
    <section className="school-statistics" id="academics" aria-labelledby="statistics-title">
        <h1 className="s" id="statistics-title">{swahili ? "TAKWIMU ZA SHULE" : "SCHOOL STATISTICS"}</h1>
        {error && <p className="statistics-error" role="alert">{error}</p>}
        {!academics && !error && <p className="statistics-loading" role="status">{swahili ? "Inapakia taarifa za shule..." : "Loading school information..."}</p>}
        <div className="statistics-grid">
            <div className="stastics-data" id="staff">
                <h2 className="h2">{swahili ? "WALIMU" : "TEACHERS"}</h2>
                <p className="p">{academics?.teachers ?? "–"}</p>
            </div>
            <div className="stastics-data">
                <h2 className="h2">{swahili ? "WANAFUNZI" : "STUDENTS"}</h2>
                <p className="p">{academics?.students ?? "–"}</p>
            </div>
            <div className="stastics-data">
                <h2 className="h2">{swahili ? "MADARASA" : "CLASSES"}</h2>
                <p className="p">{academics?.classes ?? "–"}</p>
            </div>
            <div className="stastics-data">
                <h2 className="h2">{swahili ? "MASOMO" : "SUBJECTS"}</h2>
                <p className="p">{academics?.subjects.length ?? "–"}</p>
            </div>
        </div>
        <div className="subject-list" id="subjects">
            <h2>{swahili ? "MASOMO YANAYOFUNDISHWA" : "SUBJECTS OFFERED"}</h2>
            {academics?.subjects.length ? (
                <ul>
                    {academics.subjects.map((subject) => (
                        <li key={subject}>
                            {swahili ? subjectTranslations[subject] || subject : subject}
                        </li>
                    ))}
                </ul>
            ) : (
                <p>
                    {error
                        ? swahili ? "Masomo hayawezi kupakiwa kwa sasa." : "Subjects are currently unavailable."
                        : academics
                            ? swahili ? "Orodha ya masomo haijawekwa bado." : "No subjects have been added yet."
                            : swahili ? "Inapakia masomo..." : "Loading subjects..."}
                </p>
            )}
        </div>
    </section>
)

}
export default Stastics