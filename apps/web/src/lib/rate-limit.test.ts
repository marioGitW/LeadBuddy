import { describe, expect, it } from "vitest";
import { clientIp, createRateLimit } from "./rate-limit";

describe("createRateLimit", () => {
  it("counts each key on its own and starts again after the period", () => {
    let time = 0;
    const isAllowed = createRateLimit(2, 1000, () => time);
    expect([isAllowed("a"), isAllowed("a"), isAllowed("a"), isAllowed("b")]).toEqual([
      true,
      true,
      false,
      true,
    ]);
    time = 999;
    expect(isAllowed("a")).toBe(false);
    time = 1000;
    expect(isAllowed("a")).toBe(true);
  });
});

describe("clientIp", () => {
  const ip = (headers: Record<string, string>) =>
    clientIp(new Request("http://localhost", { headers }));

  it("prefers the address from Cloudflare", () => {
    expect(ip({ "cf-connecting-ip": "1.1.1.1", "x-forwarded-for": "2.2.2.2" })).toBe("1.1.1.1");
    expect(ip({ "x-forwarded-for": "2.2.2.2, 3.3.3.3" })).toBe("2.2.2.2");
    expect(ip({})).toBe("unknown");
  });
});
