import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { decryptToken, encryptToken } from "./token-crypto.ts";

const key = randomBytes(32).toString("base64");

describe("token encryption", () => {
  it("decrypts what it encrypts", () => {
    const encrypted = encryptToken("IGAAtest-token", key);
    expect(encrypted).not.toContain("IGAAtest-token");
    expect(decryptToken(encrypted, key)).toBe("IGAAtest-token");
  });

  it("uses a new IV every time", () => {
    expect(encryptToken("same", key)).not.toBe(encryptToken("same", key));
  });

  it("rejects a changed ciphertext", () => {
    const data = Buffer.from(encryptToken("IGAAtest-token", key), "base64");
    data[data.length - 1] = data[data.length - 1]! ^ 1;
    expect(() => decryptToken(data.toString("base64"), key)).toThrow();
  });

  it("rejects the wrong key", () => {
    const other = randomBytes(32).toString("base64");
    expect(() => decryptToken(encryptToken("x", key), other)).toThrow();
  });

  it("requires a 32-byte key", () => {
    expect(() => encryptToken("x", randomBytes(16).toString("base64"))).toThrow(/32 bytes/);
  });
});
