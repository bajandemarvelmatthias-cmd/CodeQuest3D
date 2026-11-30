// The stats list in the pause menu. rows(): [{ head } | [label, value]]. DOM only, textContent only.
export function createStatsPanel(root, rows) {
  function render() {
    root.replaceChildren();
    for (const r of rows()) {
      if (r.head) {
        const h = document.createElement("h3");
        h.textContent = r.head;
        root.append(h);
        continue;
      }
      const row = document.createElement("div");
      row.className = "stat-row";
      const k = document.createElement("span");
      k.textContent = r[0];
      const v = document.createElement("b");
      v.textContent = r[1];
      row.append(k, v);
      root.append(row);
    }
  }
  return { render };
}
