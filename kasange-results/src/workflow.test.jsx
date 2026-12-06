import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import AddResults from "./pages/teacher/AddResults";
import TeacherDashboard from "./pages/teacher/Dashboard";
import MyResults from "./pages/teacher/MyResults";
import AdminResults from "./pages/admin/Results";
import { AuthProvider } from "./context/AuthContext";

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const response = (data, status = 200) => ({
  status,
  ok: status >= 200 && status < 300,
  json: async () => data,
});

describe("results workflows", () => {
  it("shows all school classes on the teacher dashboard", async () => {
    localStorage.setItem("token", "teacher-token");
    localStorage.setItem("role", "teacher");
    localStorage.setItem("name", "Mwalimu");
    const classes = [
      "Form 1A", "Form 1B", "Form 1C", "Form 1D",
      "Form 2A", "Form 2B", "Form 2C", "Form 2D", "Form 2E",
      "Form 3A", "Form 3B", "Form 3C", "Form 3D", "Form 3E",
      "Form 4A", "Form 4B", "Form 4C", "Form 4D",
    ].map((name, index) => ({ id: index + 1, name }));
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/teacher/stats"))
        return response({ students: 0, results: 0, pending: 0, approved: 0, rejected: 0 });
      if (url.endsWith("/classes")) return response(classes);
      throw new Error(`Unexpected request: ${url}`);
    }));

    render(
      <AuthProvider>
        <MemoryRouter><TeacherDashboard /></MemoryRouter>
      </AuthProvider>,
    );

    expect(await screen.findByText("Form 1A")).toBeTruthy();
    expect(screen.getByText("Form 4D")).toBeTruthy();
    expect(screen.getByText("18")).toBeTruthy();
  });

  it("shows a clear duplicate-result conflict in the teacher form", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url, options = {}) => {
      if (url.endsWith("/teacher/assignments"))
        return response({ classes: [{ id: 1, name: "Form 1" }], subjects: [{ id: 2, name: "Math" }] });
      if (url.includes("/teacher/students?"))
        return response([{ id: 3, full_name: "Test Student", reg_number: "KSS-3" }]);
      if (url.endsWith("/teacher/results") && options.method !== "POST")
        return response([]);
      if (url.endsWith("/teacher/results") && options.method === "POST")
        return response({ detail: "Matokeo ya mwanafunzi tayari yapo kwa somo, muhula na mtihani haya" }, 409);
      throw new Error(`Unexpected request: ${url}`);
    }));

    render(<MemoryRouter><AddResults /></MemoryRouter>);
    await screen.findByRole("option", { name: "Form 1" });
    const selects = screen.getAllByRole("combobox");
    fireEvent.change(selects[0], { target: { value: "1" } });
    fireEvent.change(selects[1], { target: { value: "2" } });
    expect(await screen.findByText("Test Student")).toBeTruthy();

    const numberInputs = screen.getAllByRole("spinbutton");
    fireEvent.change(numberInputs[1], { target: { value: "82" } });
    fireEvent.click(screen.getByRole("button", { name: "Tuma Matokeo" }));

    expect(await screen.findByText(/Matokeo ya mwanafunzi tayari yapo/)).toBeTruthy();
  });

  it("confirms when a teacher resubmits a rejected result", async () => {
    const rejected = {
      id: 4, student_id: 3, student_name: "Test Student", class_name: "Form 1",
      subject: "Math", term: "Term 1", exam_type: "Midterm", year: 2026,
      marks: 40, grade: "D", status: "rejected", reject_reason: "Check marks",
    };
    const fetchMock = vi.fn(async (url, options = {}) => {
      if (url.endsWith("/teacher/results/4") && options.method === "PUT")
        return response({ ok: true });
      if (url.endsWith("/teacher/results"))
        return response([rejected]);
      throw new Error(`Unexpected request: ${url}`);
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<MemoryRouter><MyResults /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Hariri" }));
    fireEvent.change(screen.getByRole("spinbutton"), { target: { value: "55" } });
    fireEvent.click(screen.getByRole("button", { name: "Hifadhi" }));

    await waitFor(() => {
      expect(window.confirm).toHaveBeenCalledWith(
        "Hifadhi alama mpya na utume matokeo haya tena kwa admin?",
      );
    });
    await waitFor(() => {
      expect(fetchMock).toHaveBeenCalledWith(
        expect.stringContaining("/teacher/results/4"),
        expect.objectContaining({ method: "PUT" }),
      );
    });
  });

  it("renders admin result audit history", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url) => {
      if (url.endsWith("/admin/results"))
        return response([{
          id: 5, student_name: "Test Student", class_name: "Form 1", subject: "Math",
          term: "Term 1", exam_type: "Midterm", year: 2026, marks: 88, grade: "A",
          teacher_name: "Mwalimu", status: "submitted",
        }]);
      if (url.endsWith("/admin/results/5/audit"))
        return response([{
          id: 1, user_id: 1, from_status: "submitted", to_status: "approved",
          reason: null, created_at: "2026-11-23T12:00:00Z",
        }]);
      throw new Error(`Unexpected request: ${url}`);
    }));
    render(<MemoryRouter><AdminResults /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Historia" }));
    expect(await screen.findByText(/submitted → approved/)).toBeTruthy();
  });
});
