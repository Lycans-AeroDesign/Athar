import { beforeEach, describe, expect, it } from "vitest";

import { clearRecentItems, forgetRecentItem, readRecentItems, recordRecentItem } from "./recentItems";

const item = (id: string, title = id) => ({ type: "failure" as const, id, title });

describe("recent items", () => {
  beforeEach(() => window.localStorage.clear());

  it("puts the latest first, without repeats, and keeps a new title", () => {
    recordRecentItem("ann", item("1"));
    recordRecentItem("ann", item("2"));
    recordRecentItem("ann", item("1", "renamed"));
    expect(readRecentItems("ann")).toEqual([item("1", "renamed"), item("2")]);
  });

  it("keeps a limited number", () => {
    for (let i = 0; i < 20; i++) recordRecentItem("ann", item(String(i)));
    expect(readRecentItems("ann")).toHaveLength(8);
  });

  it("never shows one account's items to another", () => {
    recordRecentItem("ann", item("1"));
    expect(readRecentItems("bob")).toEqual([]);
  });

  it("forgets one item, and everything on logout", () => {
    recordRecentItem("ann", item("1"));
    recordRecentItem("ann", item("2"));
    forgetRecentItem("ann", "failure", "2");
    expect(readRecentItems("ann")).toEqual([item("1")]);
    clearRecentItems();
    expect(readRecentItems("ann")).toEqual([]);
  });

  it("survives a corrupted entry", () => {
    window.localStorage.setItem("athar.recent.ann", "{oops");
    expect(readRecentItems("ann")).toEqual([]);
  });
});
