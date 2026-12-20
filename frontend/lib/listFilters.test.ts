import { beforeEach, describe, expect, it } from "vitest";

import { applyListFilterChanges, listHref, parseListFilters, rememberListSearch } from "./listFilters";

const SPEC = { status: ["OPEN", "DONE"], category: null };

describe("parseListFilters", () => {
  it("reads filters, search text and page", () => {
    const parsed = parseListFilters(new URLSearchParams("status=OPEN&category=abc&q=%20spar%20&page=3"), SPEC);
    expect(parsed).toEqual({ values: { status: "OPEN", category: "abc" }, query: "spar", page: 3 });
  });

  it("ignores values it doesn't know and broken page numbers", () => {
    for (const page of ["0", "-2", "1.5", "x"]) {
      const parsed = parseListFilters(new URLSearchParams(`status=NOPE&page=${page}`), SPEC);
      expect(parsed).toEqual({ values: { status: null, category: null }, query: "", page: 1 });
    }
  });
});

describe("applyListFilterChanges", () => {
  it("goes back to page 1 when a filter changes, and keeps unrelated parameters", () => {
    expect(applyListFilterChanges("?page=4&q=motor&x=1", { status: "OPEN" })).toBe("?q=motor&x=1&status=OPEN");
  });

  it("keeps the filters when only the page changes", () => {
    expect(applyListFilterChanges("?status=OPEN", { page: "2" })).toBe("?status=OPEN&page=2");
  });

  it("leaves nothing behind when everything is cleared", () => {
    expect(applyListFilterChanges("?status=OPEN&q=a&page=2", { status: null, q: "" })).toBe("");
  });
});

describe("listHref", () => {
  beforeEach(() => window.sessionStorage.clear());

  it("returns to the list as it was last filtered", () => {
    rememberListSearch("/failures", "?status=OPEN");
    expect(listHref("/failures")).toBe("/failures?status=OPEN");
    expect(listHref("/tests")).toBe("/tests");
    rememberListSearch("/failures", "");
    expect(listHref("/failures")).toBe("/failures");
  });
});
