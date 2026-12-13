// Keep the published grouping and reading position. Only slot availability changes in place.
(() => {
  const notice = document.querySelector("[data-new-snapshot]");
  if (!notice) return; // Offline build without an API snapshot.
  const published = Date.parse(notice.closest("[data-snapshot-time]").dataset.snapshotTime);
  const slots = document.querySelector("[data-slot-update]");
  const summary = document.querySelector("[data-board-count]");
  const rows = [...document.querySelectorAll("[data-task][data-group]")];
  const overview = !!document.querySelector("[data-board]");
  const minute = 60_000;
  let lastUpdate = published;
  let checking = false;

  async function readJson(url) {
    const response = await fetch(url, { credentials: "omit", signal: AbortSignal.timeout(10_000) });
    if (!response.ok) throw Error("Board refresh unavailable");
    return response.json();
  }

  async function checkPublication() {
    const manifest = await readJson("/data/content-manifest.json");
    if (manifest.schema === "shrincs-content-manifest/1" && Date.parse(manifest.generated_from_snapshot) > published) {
      notice.hidden = false;
    }
  }

  const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
  const fulfilledText = (n) => n ? `, ${n} fulfilled` : "";

  function updateRow(row, task) {
    const { active, slots, fulfilled, holders, state } = task;
    const occupancy = slots === 0 ? `${active} leased` : `${active} of ${plural(slots, "slot")} leased`;
    row.querySelector("[data-slots]").textContent = occupancy + fulfilledText(fulfilled) + (slots === 0 ? ", no slot limit" : "");
    row.querySelector("[data-state-change]").textContent = state === row.dataset.group ? "" : ` · Now ${state.replaceAll("-", " ")}`;

    const names = row.querySelector("[data-holders]");
    // Preserve focus and the static person links when nobody has changed.
    const previous = [...names.querySelectorAll("a")].map((a) => a.textContent);
    if (previous.join(",") === holders.join(",") && !names.hasAttribute("data-unknown") && holders.length === active) return;
    names.replaceChildren();
    names.toggleAttribute("data-unknown", holders.length < active);
    if (active && overview) names.append(" · held by ");
    for (const [i, login] of holders.entries()) {
      const link = document.createElement("a");
      link.href = `/people/${encodeURIComponent(login)}/`;
      link.textContent = login;
      names.append(i ? ", " : "", link);
    }
    if (holders.length < active) names.append(holders.length ? ", others" : "unlisted contributor");
    if (!active && !overview) names.append("Nobody");
  }

  // Same groups as boardTotals at build time. A missing row has no reported occupancy.
  function liveTotals(ids, tasks, local) {
    let active = 0, capacity = 0, unlimited = 0, unlimitedLeases = 0, fulfilled = 0, missing = 0;
    for (const id of ids) {
      const task = tasks.get(id);
      if (!task) {
        if (!local.has(id)) throw Error("Incomplete board snapshot");
        missing++;
        continue;
      }
      if (task.slots === 0) {
        unlimited++;
        unlimitedLeases += task.active;
      } else {
        active += task.active;
        capacity += task.slots;
      }
      fulfilled += task.fulfilled;
    }
    const parts = [plural(ids.length, "task")];
    if (capacity) parts.push(`${active} of ${plural(capacity, "slot")} leased`);
    if (unlimited) parts.push(`${plural(unlimitedLeases, "lease")} on ${plural(unlimited, "task")} with no slot limit`);
    if (fulfilled) parts.push(`${fulfilled} fulfilled`);
    if (missing) parts.push(missing === ids.length ? "lease data unavailable" : `no lease data for ${plural(missing, "task")}`);
    return parts.join(" · ");
  }

  async function refreshSlots() {
    const board = await readJson("/api/v1/board");
    const at = Date.parse(board.generated_at);
    const validCount = (n) => Number.isSafeInteger(n) && n >= 0;
    if (board.schema !== "shrincs-board/1" || typeof board.generated_at !== "string" || !Number.isFinite(at) ||
        Date.now() - at > 2 * minute || at > Date.now() + minute ||
        !Array.isArray(board.tasks) || !board.tasks.length) throw Error("Invalid board snapshot");
    if (at < lastUpdate) throw Error("Older board snapshot");
    const tasks = new Map();
    for (const task of board.tasks) {
      if (typeof task.id !== "string" || !task.id || tasks.has(task.id) || typeof task.state !== "string" ||
          ![task.active, task.slots, task.fulfilled].every(validCount) || !Array.isArray(task.holders) ||
          task.holders.length > task.active || !task.holders.every((login) => typeof login === "string" && /^[\w-]+$/.test(login))) {
        throw Error("Invalid board task");
      }
      tasks.set(task.id, task);
    }
    // Capped columns omit most tasks. Count the complete published set, including repo-only tasks
    // not yet imported by the API, and never replace a good reading with a partial response.
    const local = overview ? new Map(JSON.parse(summary.dataset.localSlots)) :
      new Map(rows.filter((r) => r.hasAttribute("data-local-slots")).map((r) => [r.dataset.task, Number(r.dataset.localSlots)]));
    const ids = overview ? [...summary.dataset.liveTasks.split(" ").filter(Boolean), ...local.keys()] : rows.map((r) => r.dataset.task);
    const totals = liveTotals(ids, tasks, local);
    for (const row of rows) {
      const task = tasks.get(row.dataset.task);
      if (task) updateRow(row, task);
    }
    summary.textContent = totals;
    lastUpdate = at;
    const time = document.createElement("time");
    time.dateTime = new Date(at).toISOString();
    time.textContent = time.dateTime.slice(11, 16) + " UTC";
    slots.replaceChildren(" Slots updated ", time, ".");
    const extra = tasks.size + [...local.keys()].filter((id) => !tasks.has(id)).length - ids.length;
    if (overview && extra > 0) slots.append(` ${plural(extra, "new task")} pending publication.`);
  }

  async function check() {
    if (document.hidden || checking || (!notice.hidden && !slots)) return;
    checking = true;
    await Promise.allSettled([
      notice.hidden && checkPublication(),
      slots && refreshSlots().catch(() => {
        if (!slots.querySelector("time")) slots.textContent = " Showing snapshot availability.";
        else slots.replaceChildren(" Last slot update ", slots.querySelector("time"), ". Refresh delayed.");
      }),
    ]);
    checking = false;
  }
  document.addEventListener("visibilitychange", check);
  setInterval(check, minute);
  check();
})();
