import { useEffect, useState } from "react";
import { api } from "../../api/api";
import { Msg, PageHeader } from "../../components/ui";

export default function Academics() {
  const [classes, setClasses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [className, setClassName] = useState("");
  const [subjectName, setSubjectName] = useState("");
  const [editingClass, setEditingClass] = useState(null);
  const [editingSubject, setEditingSubject] = useState(null);
  const [message, setMessage] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    setError("");
    try {
      const [classList, subjectList] = await Promise.all([
        api("/classes"),
        api("/subjects"),
      ]);
      setClasses(classList);
      setSubjects(subjectList);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (type, event) => {
    event.preventDefault();
    const isClass = type === "class";
    const editing = isClass ? editingClass : editingSubject;
    const name = isClass ? className : subjectName;
    const basePath = isClass ? "/admin/classes" : "/admin/subjects";
    const setDraft = isClass ? setClassName : setSubjectName;
    const setEditing = isClass ? setEditingClass : setEditingSubject;

    setMessage(null);
    try {
      await api(editing ? `${basePath}/${editing.id}` : basePath, {
        method: editing ? "PATCH" : "POST",
        body: JSON.stringify({ name }),
      });
      setDraft("");
      setEditing(null);
      setMessage({ text: isClass ? "Darasa limehifadhiwa ✔" : "Somo limehifadhiwa ✔", ok: true });
      await load();
    } catch (saveError) {
      setMessage({ text: saveError.message, ok: false });
    }
  };

  const remove = async (type, item) => {
    const isClass = type === "class";
    const path = isClass ? `/admin/classes/${item.id}` : `/admin/subjects/${item.id}`;
    if (!window.confirm(`Una uhakika unataka kufuta ${isClass ? "darasa" : "somo"} "${item.name}"?`)) return;

    setMessage(null);
    try {
      await api(path, { method: "DELETE" });
      setMessage({ text: isClass ? "Darasa limefutwa ✔" : "Somo limefutwa ✔", ok: true });
      await load();
    } catch (deleteError) {
      setMessage({ text: deleteError.message, ok: false });
    }
  };

  const beginEdit = (type, item) => {
    if (type === "class") {
      setEditingClass(item);
      setClassName(item.name);
    } else {
      setEditingSubject(item);
      setSubjectName(item.name);
    }
    setMessage(null);
  };

  return (
    <>
      <PageHeader title="Madarasa na Masomo" back="/admin" />
      {error && <Msg msg={{ text: error, ok: false }} />}
      {message && <Msg msg={message} />}

      <div className="panel">
        <h3>Madarasa ({classes.length})</h3>
        <form className="form-row" onSubmit={(event) => save("class", event)}>
          <input
            aria-label="Jina la darasa"
            placeholder="Mfano: Form 3A"
            value={className}
            required
            maxLength={50}
            onChange={(event) => setClassName(event.target.value)}
          />
          <button className="btn" type="submit">
            {editingClass ? "Hifadhi mabadiliko" : "Ongeza darasa"}
          </button>
          {editingClass && (
            <button
              className="btn gray"
              type="button"
              onClick={() => { setEditingClass(null); setClassName(""); }}
            >
              Ghairi
            </button>
          )}
        </form>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Jina la darasa</th><th>Hatua</th></tr></thead>
            <tbody>
              {classes.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>
                    <button className="btn small blue" type="button" onClick={() => beginEdit("class", item)}>Hariri</button>{" "}
                    <button className="btn small danger" type="button" onClick={() => remove("class", item)}>Futa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !classes.length && <p className="empty">Hakuna madarasa yaliyosajiliwa.</p>}
        </div>
      </div>

      <div className="panel">
        <h3>Masomo ({subjects.length})</h3>
        <form className="form-row" onSubmit={(event) => save("subject", event)}>
          <input
            aria-label="Jina la somo"
            placeholder="Mfano: Physics"
            value={subjectName}
            required
            maxLength={100}
            onChange={(event) => setSubjectName(event.target.value)}
          />
          <button className="btn" type="submit">
            {editingSubject ? "Hifadhi mabadiliko" : "Ongeza somo"}
          </button>
          {editingSubject && (
            <button
              className="btn gray"
              type="button"
              onClick={() => { setEditingSubject(null); setSubjectName(""); }}
            >
              Ghairi
            </button>
          )}
        </form>
        <div className="table-wrap">
          <table className="data">
            <thead><tr><th>Jina la somo</th><th>Hatua</th></tr></thead>
            <tbody>
              {subjects.map((item) => (
                <tr key={item.id}>
                  <td>{item.name}</td>
                  <td>
                    <button className="btn small blue" type="button" onClick={() => beginEdit("subject", item)}>Hariri</button>{" "}
                    <button className="btn small danger" type="button" onClick={() => remove("subject", item)}>Futa</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && !subjects.length && <p className="empty">Hakuna masomo yaliyosajiliwa.</p>}
        </div>
      </div>
    </>
  );
}
