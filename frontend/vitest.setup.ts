import "@testing-library/jest-dom/vitest";

// jsdom has no ResizeObserver; Radix's floating content (Tooltip, Popover) measures with it.
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
