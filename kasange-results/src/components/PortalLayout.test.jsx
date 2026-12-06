import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import PortalLayout from "./PortalLayout";

vi.mock("../context/AuthContext", () => ({
  useAuth: vi.fn(),
}));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function renderPortal(role, initialEntry) {
  useAuth.mockReturnValue({
    user: { role, name: role === "admin" ? "Administrator" : "Mwalimu" },
    logout: vi.fn(),
  });

  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/admin"
          element={<PortalLayout portal="Admin Portal" />}
        >
          <Route index element={<p>Admin dashboard content</p>} />
          <Route path="teachers" element={<p>Teachers content</p>} />
        </Route>
        <Route
          path="/teacher"
          element={<PortalLayout portal="Teacher Portal" />}
        >
          <Route index element={<p>Teacher dashboard content</p>} />
          <Route path="students" element={<p>Students content</p>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("role portal sidebar", () => {
  it("shows admin navigation vertically with dashboard content", () => {
    renderPortal("admin", "/admin");

    const navigation = screen.getByRole("navigation", { name: "Menyu ya admin" });
    expect(navigation).toBeTruthy();
    expect(screen.getByRole("link", { name: /Walimu/ }).getAttribute("href"))
      .toBe("/admin/teachers");
    expect(screen.getByRole("link", { name: /Dashboard/ }).className)
      .toContain("active");
    expect(screen.getByText("Admin dashboard content")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Weka Matokeo/ })).toBeNull();
  });

  it("shows teacher navigation and its own dashboard", () => {
    renderPortal("teacher", "/teacher");

    const navigation = screen.getByRole("navigation", { name: "Menyu ya teacher" });
    expect(navigation).toBeTruthy();
    expect(screen.getByRole("link", { name: /Weka Matokeo/ }).getAttribute("href"))
      .toBe("/teacher/add-results");
    expect(screen.getByText("Teacher dashboard content")).toBeTruthy();
    expect(screen.queryByRole("link", { name: /Walimu/ })).toBeNull();
  });

  it("provides an accessible menu toggle for small screens", () => {
    renderPortal("admin", "/admin");

    const toggle = screen.getByRole("button", { name: "Menyu" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Funga menyu" })
      .getAttribute("aria-expanded")).toBe("true");
  });
});
