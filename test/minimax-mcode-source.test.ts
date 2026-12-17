import { describe, expect, it } from "vitest";
import {
  MINIMAX_CODING_PLAN_PATH,
  MINIMAX_MCODE_SOURCE,
  createMiniMaxAdapter,
  extractMiniMaxMcodeCredential,
} from "../src/providers/minimax.js";

describe("minimax mcode managed login", () => {
  it("reads the live bearer token out of the mcode OAuth store", () => {
    const now = 1_797_481_000_000;
    const resolution = extractMiniMaxMcodeCredential(
      {
        schemaVersion: 1,
        records: {
          "record-a": {
            accessToken: "mmo-fixture-token",
            expiresAtMs: now + 60_000,
          },
        },
      },
      "/home/fixture/.minimax/auth/prod/en/mcode-public/auth.json",
      now,
    );

    expect(resolution).toMatchObject({
      status: "available",
      source: MINIMAX_MCODE_SOURCE,
      kind: "oauth",
    });
  });

  it("ignores an expired record instead of reading a dead token", () => {
    const now = 1_797_481_000_000;
    const resolution = extractMiniMaxMcodeCredential(
      {
        records: {
          "record-a": { accessToken: "mmo-expired", expiresAtMs: now - 1 },
        },
      },
      "/home/fixture/.minimax/auth/prod/en/mcode-public/auth.json",
      now,
    );

    expect(resolution.status).not.toBe("available");
  });

  it("asks the coding-plan endpoint for a managed login", async () => {
    const resolution = extractMiniMaxMcodeCredential(
      {
        records: {
          "record-a": {
            accessToken: "mmo-fixture-token",
            expiresAtMs: Date.now() + 60_000,
          },
        },
      },
      "/home/fixture/.minimax/auth/prod/en/mcode-public/auth.json",
    );
    const requested: string[] = [];
    const adapter = createMiniMaxAdapter({
      credential: () => resolution,
      fetch: (async (url: string) => {
        requested.push(String(url));
        return new Response(
          JSON.stringify({
            model_remains: [
              {
                model_name: "general",
                current_interval_status: 1,
                current_interval_total_count: 0,
                current_interval_usage_count: 0,
                current_interval_remaining_percent: 42,
                current_weekly_status: 1,
                current_weekly_total_count: 0,
                current_weekly_usage_count: 0,
                current_weekly_remaining_percent: 55,
                start_time: 1_797_483_600_000,
                end_time: 1_797_501_600_000,
                weekly_start_time: 1_797_206_400_000,
                weekly_end_time: 1_797_811_200_000,
              },
            ],
            base_resp: { status_code: 0, status_msg: "success" },
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }) as typeof globalThis.fetch,
    });

    const quota = await adapter.fetchQuota();

    expect(requested[0]).toContain(MINIMAX_CODING_PLAN_PATH);
    expect(quota.windows?.map((window) => window.percentRemaining)).toEqual([
      42, 55,
    ]);
  });
});
