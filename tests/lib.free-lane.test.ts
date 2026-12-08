import { beforeEach, describe, expect, it, vi } from "vitest";
import { rowsFromProviderResult } from "../src/core/rows.js";
import type { QuotaProviderContext } from "../src/lib/entries.js";
import {
  freeLaneStatus,
  isFreeModel,
  observeFailure,
  observeModelSelection,
  observeSuccess,
  readFreeLane,
} from "../src/lib/free-lane.js";
import { opencodeFreeProvider } from "../src/providers/opencode-free.js";

const STATE = Symbol.for("@slkiser/opencode-quota/opencode-free-lane/v1");

beforeEach(() => {
  const state = (
    globalThis as Record<symbol, { sessions: Map<unknown, unknown>; models: Map<unknown, unknown> }>
  )[STATE];
  state.sessions.clear();
  state.models.clear();
  vi.useRealTimers();
});

describe("OpenCode Free lane", () => {
  it("treats -free models and opencode/big-pickle as free", () => {
    expect(isFreeModel("opencode/hy4-flash-free")).toBe(true);
    expect(isFreeModel("opencode/big-pickle")).toBe(true);
    expect(isFreeModel("anthropic/claude-sonnet-5.5")).toBe(false);
  });

  it("starts at unknown with an honest status and no percentage", async () => {
    const snapshot = readFreeLane();
    expect(snapshot.verdict).toBe("unknown");
    expect(freeLaneStatus(snapshot)).toContain("Not tested yet");

    const result = await opencodeFreeProvider.fetch({} as QuotaProviderContext);
    const row = result.accounts[0]!.rows[0]!;
    expect(row.type).toBe("status");
    expect(row.text).toContain("Not tested yet");
    expect(JSON.stringify(row)).not.toContain("percentRemaining");
  });

  it("keeps the per-model row for a model id containing a slash", async () => {
    observeModelSelection("session-1", "opencode/deepseek-v4.1-flash-free");
    observeSuccess("session-1");

    const result = await opencodeFreeProvider.fetch({} as QuotaProviderContext);
    const checked = rowsFromProviderResult("opencode-free", result);
    expect(checked.debug).not.toContainEqual(expect.objectContaining({ key: "dropped_row" }));
    expect(checked.rows.map((row) => row.id)).toEqual([
      "opencode-free.availability",
      "opencode-free.model.opencode-deepseek-v4-1-flash-free",
    ]);
    expect(freeLaneStatus(readFreeLane())).toBe("Available");
  });

  it("records a real 429 as throttled without sending a request", () => {
    observeModelSelection("session-1", "opencode/hy4-flash-free");
    const observation = observeFailure("session-1", {
      type: "FreeUsageLimitError",
      status: 429,
      response: { body: "Free usage limit reached" },
      retryAfterMs: 120_000,
    });
    expect(observation?.verdict).toBe("throttled");
    expect(observation?.retryAfterMs).toBe(120_000);
    expect(readFreeLane().verdict).toBe("throttled");
    expect(freeLaneStatus(readFreeLane())).toContain("Rate limited, retry in");
  });

  it("records QuotaExceeded or message-only free usage limit errors as throttled", () => {
    observeModelSelection("session-1", "opencode/hy4-flash-free");
    const observation = observeFailure("session-1", {
      type: "QuotaExceeded",
      message: "Free usage limit reached. Free models work in OpenCode",
    });
    expect(observation?.verdict).toBe("throttled");
    expect(freeLaneStatus(readFreeLane())).toBe("Rate limited, retry in 6 h");
  });

  it("does not let another free model's success clear a live shared cooldown", () => {
    observeModelSelection("session-1", "opencode/hy4-flash-free");
    observeFailure("session-1", { type: "FreeUsageLimitError", status: 429, retryAfterMs: 60_000 });
    observeModelSelection("session-2", "opencode/deepseek-v4.1-flash-free");
    observeSuccess("session-2");

    expect(readFreeLane().verdict).toBe("throttled");

    vi.useFakeTimers();
    const start = Date.now();
    observeModelSelection("session-1", "opencode/hy4-flash-free");
    observeFailure("session-1", { type: "FreeUsageLimitError", status: 429, retryAfterMs: 1_000 });
    vi.setSystemTime(start + 2_000);
    expect(readFreeLane().verdict).not.toBe("throttled");
  });

  it("reports an expired rate-limit window as available instead of staying unknown", () => {
    vi.useFakeTimers();
    const start = Date.now();
    observeModelSelection("session-expired", "opencode/big-pickle");
    observeFailure("session-expired", {
      type: "FreeUsageLimitError",
      status: 429,
      retryAfterMs: 60_000,
    });
    expect(readFreeLane(start).verdict).toBe("throttled");

    vi.setSystemTime(start + 61_000);
    const snapshot = readFreeLane();
    expect(snapshot.verdict).toBe("available");
    expect(freeLaneStatus(snapshot)).toBe("Available");
  });

  it("reports a client-gate 403 as blocked", () => {
    observeModelSelection("session-3", "opencode/hy4-flash-free");
    observeFailure("session-3", { type: "FreeTierError", status: 403 });
    expect(readFreeLane().verdict).toBe("blocked");
    expect(freeLaneStatus(readFreeLane())).toContain("Blocked");
  });

  it("records provider.free-limit on opencode/big-pickle and unseen sessions as throttled", () => {
    observeModelSelection("session-bp", "opencode/big-pickle");
    const bigPickleObs = observeFailure("session-bp", {
      type: "provider.free-limit",
      message: "Free usage limit reached.",
      status: 429,
      retryAfterMs: 15_625_000,
    });
    expect(bigPickleObs?.model).toBe("opencode/big-pickle");
    expect(bigPickleObs?.verdict).toBe("throttled");

    const unseenObs = observeFailure("session-unseen", {
      type: "provider.free-limit",
      message: "Free usage limit reached.",
      status: 429,
      retryAfterMs: 120_000,
    });
    expect(unseenObs?.model).toBe("opencode/free");
    expect(unseenObs?.verdict).toBe("throttled");
  });

  it("ignores failures on paid models", () => {
    observeModelSelection("session-4", "anthropic/claude-sonnet-5.5");
    expect(
      observeFailure("session-4", { type: "FreeUsageLimitError", status: 429 }),
    ).toBeUndefined();
    expect(readFreeLane().observations).toHaveLength(0);
  });
});
