import bcrypt from "bcryptjs";
import { describe, expect, it } from "vitest";
import { type LoginUser, verifyCredentials } from "./credentials";

const passwordHash = bcrypt.hashSync("tajna-lozinka", 4);
const owner: LoginUser = {
  id: "user-1",
  businessId: "business-1",
  email: "owner@demo.local",
  name: "Демо Сопственик",
  role: "owner",
  passwordHash,
};
const findUser = async (email: string) => (email === owner.email ? owner : null);

describe("verifyCredentials", () => {
  it("returns the user with business and role for a correct password", async () => {
    const user = await verifyCredentials(
      { email: "owner@demo.local", password: "tajna-lozinka" },
      findUser,
    );
    expect(user).toEqual({
      id: "user-1",
      businessId: "business-1",
      email: "owner@demo.local",
      name: "Демо Сопственик",
      role: "owner",
    });
    expect(user).not.toHaveProperty("passwordHash");
  });

  it("accepts the email in any case and with spaces", async () => {
    const user = await verifyCredentials(
      { email: "  Owner@Demo.Local ", password: "tajna-lozinka" },
      findUser,
    );
    expect(user?.id).toBe("user-1");
  });

  it("rejects a wrong password", async () => {
    expect(
      await verifyCredentials({ email: "owner@demo.local", password: "pogresna" }, findUser),
    ).toBeNull();
  });

  it("rejects an unknown email", async () => {
    expect(
      await verifyCredentials({ email: "nema@demo.local", password: "tajna-lozinka" }, findUser),
    ).toBeNull();
  });

  it("rejects invalid input", async () => {
    expect(await verifyCredentials({ email: "not-an-email", password: "" }, findUser)).toBeNull();
    expect(await verifyCredentials(null, findUser)).toBeNull();
  });
});
