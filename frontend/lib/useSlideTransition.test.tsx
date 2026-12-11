import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useMeasuredSlide, useSlideTransition } from "./useSlideTransition";

function setup(dir?: "rtl") {
  const column = document.createElement("div");
  if (dir) column.style.direction = dir;
  document.body.appendChild(column);
  const ref = { current: column };
  const hook = renderHook(({ trigger }) => useSlideTransition(ref, trigger), { initialProps: { trigger: false } });
  // Prepare (or not), then flip the trigger - what the layout does when the menu is toggled.
  const toggle = (offset?: number) => {
    if (offset !== undefined) hook.result.current(offset);
    hook.rerender({ trigger: true });
  };
  return { column, toggle };
}

describe("useSlideTransition", () => {
  let frames: FrameRequestCallback[];

  beforeEach(() => {
    frames = [];
    vi.spyOn(window, "requestAnimationFrame").mockImplementation((callback) => {
      frames.push(callback);
      return frames.length;
    });
    vi.spyOn(window, "cancelAnimationFrame").mockImplementation(() => {});
  });

  afterEach(() => {
    cleanup();
    document.body.innerHTML = "";
    vi.restoreAllMocks();
  });

  function runFrames() {
    act(() => frames.splice(0).forEach((callback) => callback(0)));
  }

  it("starts at the old position, then animates the transform to zero", () => {
    const { column, toggle } = setup();
    toggle(184);
    // Applied in the layout effect, before the browser could paint the new position.
    expect(column.style.transform).toBe("translateX(184px)");
    expect(column.style.transition).toBe("none");

    runFrames();
    expect(column.style.transform).toBe("");
    expect(column.style.transition).toContain("transform 200ms");

    act(() => {
      const event = new Event("transitionend");
      Object.assign(event, { propertyName: "transform" });
      column.dispatchEvent(event);
    });
    expect(column.style.transition).toBe("");
  });

  it("mirrors the offset in right-to-left pages", () => {
    const { column, toggle } = setup("rtl");
    toggle(184);
    expect(column.style.transform).toBe("translateX(-184px)");
  });

  it("doesn't animate a change nobody prepared (a saved preference applied on load)", () => {
    const { column, toggle } = setup();
    toggle();
    expect(column.style.transform).toBe("");
    expect(frames).toHaveLength(0);
  });

  it("doesn't animate under prefers-reduced-motion", () => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn().mockReturnValue({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }),
    );
    try {
      const { column, toggle } = setup();
      toggle(184);
      expect(column.style.transform).toBe("");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("measured: slides from where the element was to where it ended up", () => {
    const column = document.createElement("div");
    document.body.appendChild(column);
    let left = 300;
    vi.spyOn(column, "getBoundingClientRect").mockImplementation(() => ({ left }) as DOMRect);
    const ref = { current: column };
    const hook = renderHook(({ trigger }) => useMeasuredSlide(ref, trigger), { initialProps: { trigger: false } });

    hook.result.current(); // capture at 300
    left = 116; // the table of contents folded away
    hook.rerender({ trigger: true });
    expect(column.style.transform).toBe("translateX(184px)");

    runFrames();
    expect(column.style.transform).toBe("");
  });
});
