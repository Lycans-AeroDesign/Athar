import { afterEach, describe, expect, it, vi } from "vitest";

import { refreshRequest } from "./auth";

const ok = () => new Response(JSON.stringify({ access: "token" }), { status: 200 });

describe("refreshRequest", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends one request for callers that overlap, and a new one afterwards", async () => {
    const fetchMock = vi.fn(async () => ok());
    vi.stubGlobal("fetch", fetchMock);
    const results = await Promise.all([refreshRequest(), refreshRequest()]);
    expect(results).toEqual([{ access: "token" }, { access: "token" }]);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await refreshRequest();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("waits for its turn when another tab is refreshing", async () => {
    const fetchMock = vi.fn(async () => ok());
    let otherTabDone = () => {};
    const otherTab = new Promise<void>((resolve) => (otherTabDone = resolve));
    const request = vi.fn(async (_name: string, task: () => Promise<unknown>) => {
      await otherTab;
      return task();
    });
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("navigator", { locks: { request } });

    const pending = refreshRequest();
    expect(fetchMock).not.toHaveBeenCalled();
    otherTabDone();
    await expect(pending).resolves.toEqual({ access: "token" });
  });

  it("can be tried again after a failure", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 401 })),
    );
    await expect(refreshRequest()).rejects.toThrow();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ok()),
    );
    await expect(refreshRequest()).resolves.toEqual({ access: "token" });
  });
});
