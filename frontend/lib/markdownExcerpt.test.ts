import { describe, expect, it } from "vitest";

import { markdownExcerpt } from "./markdownExcerpt";

describe("markdownExcerpt", () => {
  it("strips headings, emphasis, list markers and link targets", () => {
    const source =
      "## Overview\n\nStart with **2D airfoil** analysis.\n\n- See [the guide](/knowledge/articles/1)\n1. Then `XFLR5`";
    expect(markdownExcerpt(source)).toBe("Overview Start with 2D airfoil analysis. See the guide Then XFLR5");
  });

  it("drops images and code blocks", () => {
    expect(markdownExcerpt("Intro ![wing](x.png)\n```\ncode\n```\nend")).toBe("Intro end");
  });

  it("returns an empty string for empty input", () => {
    expect(markdownExcerpt("  \n ")).toBe("");
  });
});
