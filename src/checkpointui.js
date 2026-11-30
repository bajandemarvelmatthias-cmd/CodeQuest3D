// The checkpoint list in the pause menu: one row per slot with Save and Load. DOM only, textContent only.
// list(): from listCheckpoints. onSave(slot) and onLoad(slot) return true when it worked.
export function createCheckpointPanel(root, { list, onSave, onLoad }) {
  function render(msg = "") {
    root.replaceChildren();
    list().forEach((cp, i) => {
      const row = document.createElement("div");
      row.className = "cp-row";
      const info = document.createElement("span");
      info.textContent = cp ? `Slot ${i + 1}: ${cp.label} (${new Date(cp.time).toLocaleString()})` : `Slot ${i + 1}: empty`;
      const save = document.createElement("button");
      save.type = "button";
      save.textContent = "Save";
      save.onclick = () => render(onSave(i) ? `Checkpoint saved in slot ${i + 1}.` : "Could not save the checkpoint.");
      const load = document.createElement("button");
      load.type = "button";
      load.textContent = "Load";
      load.disabled = !cp;
      load.onclick = () => { if (!onLoad(i)) render("Could not load that checkpoint."); };
      row.append(info, save, load);
      root.append(row);
    });
    const p = document.createElement("p");
    p.setAttribute("role", "status");
    p.textContent = msg;
    root.append(p);
  }
  return { render };
}
