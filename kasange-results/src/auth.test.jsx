import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./context/AuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import Login from "./pages/Login";
import AccountSettings from "./pages/AccountSettings";
import { SCHOOL_SITE_URL } from "./components/PublicNavbar";

const originalReferrer = document.referrer;

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  Object.defineProperty(document, "referrer", {
    configurable: true,
    value: originalReferrer,
  });
});

function renderWithAuth(children, initialEntry = "/") {
  return render(
    <AuthProvider>
      <MemoryRouter initialEntries={[initialEntry]}>{children}</MemoryRouter>
    </AuthProvider>,
  );
}

describe("portal authentication screens", () => {
  it("shows school navigation and a Back button to the public homepage", () => {
    renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      "/login",
    );

    expect(screen.getByRole("navigation", { name: "Menyu kuu ya tovuti" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "HOME" }).getAttribute("href"))
      .toMatch(/\/#home$/);
    expect(screen.getByRole("link", { name: "Back" })
      .getAttribute("href")).toMatch(/\/#home$/);
    expect(screen.getByRole("link", { name: "HOME" }).getAttribute("target")).toBeNull();
    expect(screen.getByRole("heading", { name: "Mfumo wa Matokeo ya Wanafunzi" }))
      .toBeTruthy();
    expect(screen.getByText("Ingia kwa akaunti ya Mwalimu au Admin")).toBeTruthy();
    expect(screen.getByText("Akaunti ya kuingia hutolewa na admin wa shule.")).toBeTruthy();
    expect(screen.getByText("Tafadhali weka taarifa sahihi, vinginevyo wasiliana na admin"))
      .toBeTruthy();
  });

  it("uses browser history to return to the previous school section", () => {
    Object.defineProperty(document, "referrer", {
      configurable: true,
      value: `${new URL(SCHOOL_SITE_URL).origin}/#gallery`,
    });
    const goBack = vi.spyOn(window.history, "back").mockImplementation(() => {});

    renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      "/login",
    );

    fireEvent.click(screen.getByRole("link", { name: "Back" }));
    expect(goBack).toHaveBeenCalledOnce();
  });

  it("lets a user show and hide the password without submitting the form", () => {
    renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
      </Routes>,
      "/login",
    );

    const password = screen.getByLabelText("PASSWORD");
    expect(password.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Onyesha password" }));
    expect(password.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "Ficha password" }));
    expect(password.type).toBe("password");
  });

  it("logs in and sends the user to the correct role portal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: "access",
        refresh_token: "refresh",
        role: "teacher",
        name: "Mwalimu",
        must_change_password: false,
      }),
    }));

    renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/teacher" element={<p>Teacher portal</p>} />
        <Route path="/admin" element={<p>Admin portal</p>} />
      </Routes>,
      "/login",
    );
    fireEvent.change(screen.getByLabelText("EMAIL"), {
      target: { value: "teacher@example.com" },
    });
    fireEvent.change(screen.getByLabelText("PASSWORD"), {
      target: { value: "Teacher123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "LOGIN" }));

    expect(await screen.findByText("Teacher portal")).toBeTruthy();
    expect(localStorage.getItem("refresh_token")).toBe("refresh");
  });

  it("logs in an administrator and sends them to the admin portal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        access_token: "admin-access",
        refresh_token: "admin-refresh",
        role: "admin",
        name: "Administrator",
        must_change_password: false,
      }),
    }));

    renderWithAuth(
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/teacher" element={<p>Teacher portal</p>} />
        <Route path="/admin" element={<p>Admin portal</p>} />
      </Routes>,
      "/login",
    );
    fireEvent.change(screen.getByLabelText("EMAIL"), {
      target: { value: "admin@example.com" },
    });
    fireEvent.change(screen.getByLabelText("PASSWORD"), {
      target: { value: "Admin123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "LOGIN" }));

    expect(await screen.findByText("Admin portal")).toBeTruthy();
    expect(localStorage.getItem("role")).toBe("admin");
  });

  it("prevents a teacher from opening admin routes", async () => {
    localStorage.setItem("token", "teacher-token");
    localStorage.setItem("role", "teacher");
    localStorage.setItem("name", "Mwalimu");
    renderWithAuth(
      <Routes>
        <Route path="/admin" element={
          <ProtectedRoute role="admin"><p>Admin page</p></ProtectedRoute>
        } />
        <Route path="/teacher" element={<p>Teacher page</p>} />
      </Routes>,
      "/admin",
    );
    expect(await screen.findByText("Teacher page")).toBeTruthy();
    expect(screen.queryByText("Admin page")).toBeNull();
  });

  it("blocks a weak password before sending a change request", async () => {
    localStorage.setItem("token", "teacher-token");
    localStorage.setItem("role", "teacher");
    vi.stubGlobal("fetch", vi.fn());
    renderWithAuth(<AccountSettings />, "/teacher/account");
    fireEvent.change(screen.getByLabelText("Password ya zamani"), {
      target: { value: "OldPassword1" },
    });
    fireEvent.change(screen.getByLabelText("Password mpya"), {
      target: { value: "teacher123" },
    });
    fireEvent.change(screen.getByLabelText("Rudia password mpya"), {
      target: { value: "teacher123" },
    });
    fireEvent.submit(screen.getByRole("button", { name: "Badilisha Password" }).closest("form"));

    await waitFor(() => {
      expect(screen.getByText("Password lazima iwe na herufi kubwa")).toBeTruthy();
    });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("allows an administrator to change their password from account settings", async () => {
    localStorage.setItem("token", "admin-token");
    localStorage.setItem("role", "admin");
    localStorage.setItem("name", "Administrator");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 200,
      ok: true,
      json: async () => ({
        access_token: "updated-admin-token",
        refresh_token: "updated-admin-refresh",
      }),
    }));

    renderWithAuth(<AccountSettings />, "/admin/account");
    fireEvent.change(screen.getByLabelText("Password ya zamani"), {
      target: { value: "OldAdmin123" },
    });
    fireEvent.change(screen.getByLabelText("Password mpya"), {
      target: { value: "NewAdmin123" },
    });
    fireEvent.change(screen.getByLabelText("Rudia password mpya"), {
      target: { value: "NewAdmin123" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Badilisha Password" }));

    expect(await screen.findByText("Password imebadilishwa kwa mafanikio")).toBeTruthy();
    expect(fetch).toHaveBeenCalledWith(
      expect.stringContaining("/auth/change-password"),
      expect.objectContaining({ method: "POST" }),
    );
    expect(localStorage.getItem("token")).toBe("updated-admin-token");
  });
});
