import { CELL, cellCenter } from "./grid.js";

// World offset (meters, x east, z south) to radar screen offset for a player looking along `yaw`: straight ahead is up.
export const toRadar = (dx, dz, yaw) => [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];

// Ids of the npcs whose current page is a quiz or the boss: the quests still waiting for the player.
export function pendingIds(game, npcs) {
  const out = new Set();
  for (const n of npcs) {
    const p = game.pick(n.id);
    if (p && (p.quiz || p.boss)) out.add(n.id);
  }
  return out;
}

// Things to show on the radar for one map: npcs, and doors (lit when they lead, from the village, to a building with a pending quest).
// Returns [{ x, z, kind: "npc" | "door", pending, name }] with x and z in meters.
export function radarItems(game, mapId, npcs, doors, mapName) {
  const pending = pendingIds(game, npcs);
  const pendingMaps = new Set(npcs.filter((n) => pending.has(n.id)).map((n) => n.map));
  const items = npcs.filter((n) => n.map === mapId).map((n) => ({ x: cellCenter(n.x), z: cellCenter(n.y), kind: "npc", pending: pending.has(n.id), name: n.name }));
  for (const d of doors.filter((d) => d.map === mapId)) {
    const to = game.pickDoor(d)?.to;
    if (!to) continue;
    items.push({ x: cellCenter(d.x), z: cellCenter(d.y), kind: "door", pending: to.map !== 2 && pendingMaps.has(to.map), name: mapName(to.map) });
  }
  return items;
}

const COLORS = { ".": "#5f7f3f", "#": "#3a3a2c", "~": "#2f5a7a", B: "#7a5530" };

// Round heading-up radar on a 2d canvas. draw() every frame. `caption` shows the nearest pending quest.
export function createMinimap(canvas, caption) {
  const ctx = canvas.getContext("2d");
  const S = canvas.width;
  const c = S / 2;
  let lastText = "";

  function draw({ grid, items, px, pz, yaw, radius, t }) {
    const k = c / radius; // pixels per meter
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(c, c, c - 3, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = "#16130f";
    ctx.fillRect(0, 0, S, S);

    ctx.save(); // terrain in world meters, turned so the player's heading is up
    ctx.translate(c, c);
    ctx.rotate(yaw);
    ctx.scale(k, k);
    ctx.translate(-px, -pz);
    const span = Math.ceil(radius / CELL) + 1;
    const cx0 = Math.floor(px / CELL);
    const cy0 = Math.floor(pz / CELL);
    for (let cy = Math.max(0, cy0 - span); cy <= Math.min(grid.h - 1, cy0 + span); cy++)
      for (let cx = Math.max(0, cx0 - span); cx <= Math.min(grid.w - 1, cx0 + span); cx++) {
        ctx.fillStyle = COLORS[grid.rows[cy][cx]] ?? COLORS["#"];
        ctx.fillRect(cx * CELL, cy * CELL, CELL + 0.06, CELL + 0.06);
      }
    ctx.restore();

    let nearest = null;
    const pulse = 1 + 0.25 * Math.sin(t * 5);
    for (const it of items) {
      const [dx, dy] = toRadar(it.x - px, it.z - pz, yaw);
      const sx = dx * k;
      const sy = dy * k;
      const dist = Math.hypot(sx, sy);
      if (it.pending && (!nearest || dist < nearest.dist)) nearest = { ...it, dist: dist / k };
      const edge = c - 14;
      if (dist > edge && !it.pending) continue; // only quests point in from outside the radar
      const f = dist > edge ? edge / dist : 1;
      const x = c + sx * f;
      const y = c + sy * f;
      ctx.save();
      ctx.translate(x, y);
      if (dist > edge) {
        ctx.rotate(Math.atan2(sy, sx) + Math.PI / 2); // arrow on the rim, pointing at the quest
        ctx.fillStyle = "#e0b040";
        ctx.strokeStyle = "#000";
        ctx.beginPath();
        ctx.moveTo(0, -11);
        ctx.lineTo(9, 7);
        ctx.lineTo(-9, 7);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (it.kind === "door") {
        ctx.fillStyle = it.pending ? "#e0b040" : "#e8d5a3";
        ctx.strokeStyle = "#000";
        const r = it.pending ? 9 * pulse : 6;
        ctx.fillRect(-r / 2, -r / 2, r, r);
        ctx.strokeRect(-r / 2, -r / 2, r, r);
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, it.pending ? 11 * pulse : 5, 0, Math.PI * 2);
        ctx.fillStyle = it.pending ? "#e0b040" : "#c9a227";
        ctx.fill();
        ctx.strokeStyle = "#000";
        ctx.lineWidth = 2;
        ctx.stroke();
        if (it.pending) {
          ctx.fillStyle = "#000";
          ctx.font = "bold 16px system-ui, sans-serif";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("!", 0, 1);
        }
      }
      ctx.restore();
    }

    const [nx, ny] = toRadar(0, -1, yaw); // north tick
    ctx.fillStyle = "#fff";
    ctx.font = "bold 16px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("N", c + nx * (c - 12), c + ny * (c - 12));

    ctx.fillStyle = "#fff"; // the player, always pointing up
    ctx.strokeStyle = "#000";
    ctx.beginPath();
    ctx.moveTo(c, c - 11);
    ctx.lineTo(c + 8, c + 9);
    ctx.lineTo(c, c + 4);
    ctx.lineTo(c - 8, c + 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    const text = nearest ? `! ${nearest.name} · ${Math.round(nearest.dist)} m` : "No quests waiting here";
    if (text !== lastText && caption) caption.textContent = lastText = text;
  }
  return { draw };
}
