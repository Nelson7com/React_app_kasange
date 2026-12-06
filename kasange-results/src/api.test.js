import { beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "./api/api";
import { mockApi, mockLogin } from "./api/mock";

describe("portal API authentication", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("starts without credentials", () => {
    expect(localStorage.getItem("token")).toBeNull();
    expect(localStorage.getItem("refresh_token")).toBeNull();
  });

  it("shows a clear conflict from the API instead of masking duplicate records", async () => {
    localStorage.setItem("token", "valid");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
      status: 409,
      ok: false,
      json: async () => ({ detail: "Matokeo ya mwanafunzi tayari yapo" }),
    }));
    await expect(api("/teacher/results", { method: "POST" }))
      .rejects.toThrow("Matokeo ya mwanafunzi tayari yapo");
  });

  it("keeps mock class and subject choices aligned with main.py", async () => {
    const login = await mockLogin("admin@shule.com", "admin123");
    localStorage.setItem("token", login.access_token);

    const [classes, subjects] = await Promise.all([
      mockApi("/classes"),
      mockApi("/subjects"),
    ]);

    expect(classes.map((item) => item.name)).toEqual([
      "Form 1A", "Form 1B", "Form 1C", "Form 1D",
      "Form 2A", "Form 2B", "Form 2C", "Form 2D", "Form 2E",
      "Form 3A", "Form 3B", "Form 3C", "Form 3D", "Form 3E",
      "Form 4A", "Form 4B", "Form 4C", "Form 4D",
    ]);
    expect(subjects.map((item) => item.name)).toEqual([
      "Mathematics", "English", "Kiswahili", "Biology", "Computer",
      "Historia ya Tanzania", "Physics", "Chemistry", "Geography", "Others",
    ]);
  });
});
