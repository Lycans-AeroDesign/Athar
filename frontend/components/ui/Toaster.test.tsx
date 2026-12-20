import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { toast } from "@/lib/toast";

import { Toaster } from "./Toaster";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

describe("Toaster", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("shows a toast and takes it away again", () => {
    render(<Toaster />);
    act(() => void toast({ message: "Saved." }));
    expect(screen.getByText("Saved.")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(4000));
    expect(screen.queryByText("Saved.")).toBeNull();
  });

  it("runs the action once, and stays up longer to allow it", () => {
    const onAction = vi.fn();
    render(<Toaster />);
    act(() => void toast({ message: "Moved", action: { label: "Undo", onAction } }));
    act(() => vi.advanceTimersByTime(5000));
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(screen.queryByText("Moved")).toBeNull();
  });

  it("waits while the pointer is over it", () => {
    render(<Toaster />);
    act(() => void toast({ message: "Read me" }));
    fireEvent.pointerEnter(screen.getByText("Read me").parentElement!);
    act(() => vi.advanceTimersByTime(20000));
    expect(screen.getByText("Read me")).toBeInTheDocument();
  });
});
