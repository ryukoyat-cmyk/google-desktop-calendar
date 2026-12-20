const crypto = require("node:crypto");
function operation(x, s) {
  const bad = () => {
    throw Error("일정 입력을 확인하세요.");
  };
  if (
    !x ||
    Object.keys(x).some(
      (k) =>
        ![
          "kind",
          "group",
          "title",
          "id",
          "date",
          "completed",
          "remove",
        ].includes(k),
    ) ||
    !["event", "task"].includes(x.kind) ||
    typeof x.title !== "string" ||
    !x.title.trim() ||
    x.title.length > 1000 ||
    typeof x.group !== "string" ||
    !(x.kind === "task" && x.date === "" || typeof x.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && Number.isFinite(Date.parse(x.date)) && new Date(x.date).toISOString().slice(0, 10) === x.date)
  )
    bad();
  for (const k of ["remove", "completed"])
    if (x[k] !== undefined && typeof x[k] !== "boolean") bad();
  const task = x.kind === "task";
  if (
    !(task ? s.lists : s.calendars).some(
      (c) =>
        c.id === x.group &&
        (task || ["owner", "writer"].includes(c.accessRole)),
    )
  )
    bad();
  const old = (task ? s.tasks : s.events).find(
    (e) => e.id === x.id && (task ? e.listId : e.calendarId) === x.group,
  );
  if (
    x.id !== undefined &&
    (!old?.etag ||
      typeof x.id !== "string" ||
      s.queue.some((q) => q.group === x.group && q.id === x.id))
  )
    bad();
  if (x.remove && !old) bad();
  return {
    ...x,
    op: crypto.randomBytes(16).toString("hex"),
    originalEtag: old?.etag,
    owner: s.owner,
  };
}
async function flush(s, save, send) {
  while (s.queue.length) {
    const q = s.queue[0];
    if (!s.owner || q.owner !== s.owner) throw Error("계정 불일치");
    if (q.conflict) break;
    if (q.sending) {
      q.conflict = true;
      save();
      break;
    }
    q.sending = true;
    save();
    try {
      await send(q);
    } catch (e) {
      q.sending = false;
      const uncertain = !e.status || e.status >= 500;
      q.conflict =
        !!(uncertain && q.kind === "task" && !q.id) ||
        (!uncertain && ![429, 401].includes(e.status));
      save();
      break;
    }
    s.queue.shift();
    save();
  }
}
module.exports = { operation, flush };
