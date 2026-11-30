// Local accounts. Single player, but each player registers a name and a password, and gets their own autosave and checkpoints.
// shortcut: everything stays in this browser's localStorage, so this is a profile lock and not real security. Add a server when saves must follow the player.
const KEY = "codequest3d.accounts";
const SESSION = "codequest3d.session";
const NAME = /^[A-Za-z0-9_ -]{3,16}$/;
// One separate admin account, id "admin". Players cannot register that name. It is created on its first login with the default password below, which the admin should change in the Admin panel.
// shortcut: the account and its role live in localStorage next to the rest, so anyone with dev tools can change them. This is RBAC for the UI and the data layer, not security. A server must enforce it when the game gets one.
export const ADMIN = "admin";
export const DEFAULT_ADMIN_PASSWORD = "admin1234";
const PERMS = { admin: ["quiz.edit", "admin.password", "players.manage"], player: [] };
const roleOf = (id) => (id === ADMIN ? "admin" : "player");
const allowed = (id, perm) => PERMS[roleOf(id)].includes(perm);
const players = (d) => Object.keys(d.users).filter((id) => id !== ADMIN);
const isActive = (u) => u.active !== false; // accounts made before deactivation existed count as active

async function hash(pw, salt) {
  const text = `${salt}:${pw}`;
  if (globalThis.crypto?.subtle) {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  }
  let h = 2166136261; // plain pages (not https or localhost) have no crypto.subtle
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0;
  return `f${h.toString(16)}`;
}

// `store` and `session` are for tests.
export function createAccounts(store, session) {
  const disk = () => store ?? globalThis.localStorage;
  const tab = () => session ?? globalThis.sessionStorage;
  const read = () => {
    try {
      const d = JSON.parse(disk().getItem(KEY));
      return d && typeof d.users === "object" && d.users ? d : { users: {}, last: "" };
    } catch {
      return { users: {}, last: "" };
    }
  };
  const write = (d) => {
    try {
      disk().setItem(KEY, JSON.stringify(d));
      return true;
    } catch {
      return false;
    }
  };
  const remember = (name) => { try { tab().setItem(SESSION, name); } catch { /* the player logs in again next time */ } };
  const salt = () => [...crypto.getRandomValues(new Uint8Array(8))].map((x) => x.toString(16).padStart(2, "0")).join("");

  return {
    any: () => players(read()).length > 0,
    last: () => read().last,
    // The account this tab is logged in as (survives a reload), or null.
    current: () => {
      try {
        const n = tab().getItem(SESSION);
        const u = n && read().users[n];
        return u && isActive(u) ? n : null; // a deactivated account is logged out on its next reload
      } catch {
        return null;
      }
    },
    async register(name, pw, again) {
      name = String(name).trim();
      if (name.toLowerCase() === ADMIN) return { ok: false, error: "That name is reserved." };
      if (!NAME.test(name)) return { ok: false, error: "Name: 3 to 16 letters, digits, space, - or _." };
      if (String(pw).length < 4) return { ok: false, error: "Password: at least 4 characters." };
      if (pw !== again) return { ok: false, error: "The passwords do not match." };
      const d = read();
      const id = name.toLowerCase();
      if (d.users[id]) return { ok: false, error: "That name is taken. Log in instead." };
      const s = salt();
      d.users[id] = { name, salt: s, hash: await hash(pw, s), active: true, at: Date.now() };
      (d.notices ??= []).push({ id, name, at: Date.now(), read: false }); // the admin sees this on the dashboard
      d.last = id;
      if (!write(d)) return { ok: false, error: "Could not save the account. Is storage disabled?" };
      remember(id);
      return { ok: true, user: id };
    },
    async login(name, pw) {
      const d = read();
      const id = String(name).trim().toLowerCase();
      if (id === ADMIN && !d.users[ADMIN]) {
        const s = salt(); // first admin login: create the account with the default password
        d.users[ADMIN] = { name: ADMIN, salt: s, hash: await hash(DEFAULT_ADMIN_PASSWORD, s), fresh: true };
      }
      const u = d.users[id];
      if (!u || u.hash !== (await hash(pw, u.salt))) return { ok: false, error: "Wrong name or password." };
      if (!isActive(u)) return { ok: false, error: "This account is deactivated. Ask the admin to activate it." };
      if (id !== ADMIN) d.last = id;
      write(d);
      remember(id);
      return { ok: true, user: id };
    },
    // Admin only: every player with the state of the account. Nothing is ever deleted, only switched off and on.
    list(actor) {
      const d = read();
      if (!this.can(actor, "players.manage")) return [];
      return players(d).map((id) => ({ id, name: d.users[id].name, active: isActive(d.users[id]), at: d.users[id].at ?? 0 }));
    },
    setActive(actor, id, on) {
      const d = read();
      if (!this.can(actor, "players.manage") || id === ADMIN || !d.users[id]) return { ok: false, error: "Only the admin can do this." };
      d.users[id].active = !!on;
      return write(d) ? { ok: true } : { ok: false, error: "Could not save. Is storage disabled?" };
    },
    // Registration notices for the admin, newest first.
    notices(actor) {
      return this.can(actor, "players.manage") ? (read().notices ?? []).slice().reverse() : [];
    },
    markRead(actor) {
      const d = read();
      if (!this.can(actor, "players.manage")) return false;
      (d.notices ?? []).forEach((n) => { n.read = true; });
      return write(d);
    },
    role: (id) => roleOf(id),
    // Asked fresh every time, so the answer never goes stale.
    can: (id, perm) => !!read().users[id] && allowed(id, perm),
    // True until the admin has changed the default password.
    usingDefault: (id) => id === ADMIN && !!read().users[ADMIN]?.fresh,
    async changePassword(actor, current, next, again) {
      const d = read();
      const u = d.users[actor];
      if (!u || !allowed(actor, "admin.password")) return { ok: false, error: "Only the admin can change this." };
      if (u.hash !== (await hash(current, u.salt))) return { ok: false, error: "The current password is wrong." };
      if (String(next).length < 8) return { ok: false, error: "New password: at least 8 characters." };
      if (next === DEFAULT_ADMIN_PASSWORD) return { ok: false, error: "Pick a password other than the default." };
      if (next !== again) return { ok: false, error: "The new passwords do not match." };
      u.salt = salt();
      u.hash = await hash(next, u.salt);
      delete u.fresh;
      return write(d) ? { ok: true } : { ok: false, error: "Could not save. Is storage disabled?" };
    },
    displayName: (id) => read().users[id]?.name ?? id,
    logout: () => { try { tab().removeItem(SESSION); } catch { /* nothing to remove */ } },
  };
}
