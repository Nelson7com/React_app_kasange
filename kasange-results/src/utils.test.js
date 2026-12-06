import { describe, expect, it } from "vitest";
import { gradeOf, passwordError } from "./utils";

describe("portal utilities", () => {
  it("calculates grades consistently", () => {
    expect(gradeOf(75)).toBe("A");
    expect(gradeOf(65)).toBe("B");
    expect(gradeOf(45)).toBe("C");
    expect(gradeOf(30)).toBe("D");
    expect(gradeOf(29)).toBe("F");
  });

  it("validates password strength and byte length", () => {
    expect(passwordError("Teacher123")).toBe("");
    expect(passwordError("teacher123")).not.toBe("");
    expect(passwordError("TEACHER")).not.toBe("");
    expect(passwordError("A1" + "x".repeat(71))).not.toBe("");
  });
});
