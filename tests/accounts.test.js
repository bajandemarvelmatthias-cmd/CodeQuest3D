import test from "node:test";
import assert from "node:assert";
import { createAccounts, DEFAULT_ADMIN_PASSWORD } from "../src/accounts.js";

const fakeStore = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
};
const make = () => createAccounts(fakeStore(), fakeStore());

test("players cannot take the admin name, and a player has no admin rights", async () => {
  const a = make();
  assert.equal((await a.register("Admin", "secret", "secret")).ok, false);
  await a.register("Bob", "secret", "secret");
  assert.equal(a.role("bob"), "player");
  assert.equal(a.can("bob", "quiz.edit"), false);
  assert.equal(a.can("nobody", "quiz.edit"), false);
  assert.equal(a.any(), true);
});

test("the admin account appears on first login with the default password and is not a player", async () => {
  const a = make();
  assert.equal(a.any(), false);
  assert.equal((await a.login("admin", "wrong")).ok, false);
  assert.equal((await a.login("Admin", DEFAULT_ADMIN_PASSWORD)).ok, true);
  assert.equal(a.can("admin", "quiz.edit"), true);
  assert.equal(a.usingDefault("admin"), true);
  assert.equal(a.any(), false); // the register screen logic ignores the admin
  assert.equal(a.setActive("admin", "admin", false).ok, false);
});

test("the admin changes the password, the old one stops working, a player cannot", async () => {
  const a = make();
  await a.login("admin", DEFAULT_ADMIN_PASSWORD);
  await a.register("Bob", "secret", "secret");
  assert.equal((await a.changePassword("bob", "secret", "newpassword", "newpassword")).ok, false);
  assert.equal((await a.changePassword("admin", "nope", "newpassword", "newpassword")).ok, false);
  assert.equal((await a.changePassword("admin", DEFAULT_ADMIN_PASSWORD, "short", "short")).ok, false);
  assert.equal((await a.changePassword("admin", DEFAULT_ADMIN_PASSWORD, "newpassword", "different")).ok, false);
  assert.equal((await a.changePassword("admin", DEFAULT_ADMIN_PASSWORD, "newpassword", "newpassword")).ok, true);
  assert.equal(a.usingDefault("admin"), false);
  assert.equal((await a.login("admin", DEFAULT_ADMIN_PASSWORD)).ok, false);
  assert.equal((await a.login("admin", "newpassword")).ok, true);
});

test("registering notifies the admin, who can deactivate and activate a player", async () => {
  const a = make();
  await a.login("admin", DEFAULT_ADMIN_PASSWORD);
  await a.register("Bob", "secret", "secret");
  assert.equal(a.notices("admin").filter((n) => !n.read).length, 1);
  assert.deepEqual(a.notices("bob"), []);
  assert.equal(a.setActive("bob", "bob", false).ok, false);
  assert.equal(a.setActive("admin", "bob", false).ok, true);
  assert.equal(a.current(), null);
  assert.equal((await a.login("bob", "secret")).ok, false);
  assert.equal(a.setActive("admin", "bob", true).ok, true);
  assert.equal((await a.login("bob", "secret")).ok, true);
  a.markRead("admin");
  assert.equal(a.notices("admin").filter((n) => !n.read).length, 0);
});
