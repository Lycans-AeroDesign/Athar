import { describe, expect, it, vi } from "vitest";

import { matchCommands } from "./commands";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));
vi.mock("@/lib/auth/AuthProvider", () => ({ useAuth: () => ({ user: null }) }));

const commands = ["New failure report", "Go to Failures", "Go to Tests"].map((label) => ({
  id: label,
  label,
  icon: "add",
  href: "/",
}));
const labels = (query: string, limit = 5) => matchCommands(commands, query, limit).map((command) => command.label);

describe("matchCommands", () => {
  it("matches every word in any order and case", () => {
    expect(labels("FAILURE new")).toEqual(["New failure report"]);
    expect(labels("fail")).toEqual(["New failure report", "Go to Failures"]);
  });

  it("offers nothing without text, and respects the limit", () => {
    expect(labels("  ")).toEqual([]);
    expect(labels("go", 1)).toEqual(["Go to Failures"]);
  });
});
