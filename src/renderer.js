const $ = (id) => document.getElementById(id),
  api = window.calendar;
let dragging = null;
let data = { events: [], tasks: [], calendars: [], lists: [] },
  month = new Date(),
  editing = null,
  hidden = new Set();
const iso = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const status = (s) => ($("status").textContent = s);
const run = async (f) => {
  try {
    const d = await f();
    if (d?.events) {
      data = d;
      render();
    }
    status(
      (data.desktopError ||
        ((data.queue || []).length
          ? "미전송 " + data.queue.length + "건"
          : "완료")) +
        (data.lastSync
          ? " · " + new Date(data.lastSync).toLocaleTimeString("ko-KR")
          : ""),
    );
  } catch (e) {
    status(e.message);
  }
};
const lunar = new Intl.DateTimeFormat("ko-KR-u-ca-dangi", {
  month: "numeric",
  day: "numeric",
});
const fixed = {
  "01-01": "신정",
  "03-01": "삼일절",
  "05-05": "어린이날",
  "06-06": "현충일",
  "08-15": "광복절",
  "10-03": "개천절",
  "10-09": "한글날",
  "12-25": "성탄절",
};
function render() {
  document.documentElement.style.setProperty("--bg-opacity",String(data.settings?.opacity??.7))
  $("connect").hidden=data.connected
  $("connect").textContent=data.reauth?"Google 재로그인":"Google 계정으로 로그인"
  $("connect").disabled=data.loginAvailable===false
  const syncLabel=(name,state)=>name+" "+(data.connected?(state?.ok?"동기화됨 "+new Date(state.at).toLocaleTimeString("ko-KR"):state?.error||"확인 중"):"연결 필요")
  $("connections").textContent=syncLabel("Calendar",data.calendarSync)+" · "+syncLabel("Tasks",data.taskSync)

  $("info").textContent = [
    data.legacy ? "구버전 파일 있음 · 이전 안내 확인" : "",
    data.notice,
    data.connected ? "로그인됨" : data.reauth ? "재로그인 필요" : data.loginAvailable===false ? "로그인 지원 배포본 필요" : "Google 연결 필요",
    "미전송 " + (data.queue?.length || 0) + "건",
  ]
    .filter(Boolean)
    .join(" · ");
  $("month").textContent = `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
  $("grid").replaceChildren();
  const first = new Date(month.getFullYear(), month.getMonth(), 1);
  first.setDate(1 - first.getDay());
  for (let i = 0; i < 42; i++) {
    const d = new Date(first);
    d.setDate(d.getDate() + i);
    const date = iso(d),
      cell = document.createElement("section");
    cell.className =
      "day" +
      (d.getMonth() !== month.getMonth() ? " muted" : "") +
      (date === iso(new Date()) ? " today" : "");
    const n = document.createElement("span");
    n.className = "number";
    n.textContent = d.getDate();
    cell.append(n);
    const l = document.createElement("span");
    l.className = "lunar";
    l.textContent = lunar.format(d);
    cell.append(l);
    const holiday =
      (data.holidays || [])
        .filter((h) => h.start?.date === date)
        .map((h) => h.summary)
        .join(", ") || fixed[date.slice(5)];
    if (holiday) {
      const h = document.createElement("div");
      h.className = "holiday";
      h.textContent = holiday;
      cell.append(h);
    }
    const entries = [
      ...data.events
        .filter((e) => {
          const s = e.start?.date || e.start?.dateTime&&iso(new Date(e.start.dateTime)),
            end = e.end?.date || e.end?.dateTime&&iso(new Date(Date.parse(e.end.dateTime)-1));
          return (
            !hidden.has(e.calendarId) &&
            (s === date || (s < date && (e.end.date?date < end:date <= end)))
          );
        })
        .map((e) => ({
          kind: "event",
          id: e.id,
          group: e.calendarId,
          title: e.summary || "(제목 없음)",
          date: e.start.date || iso(new Date(e.start.dateTime)),
        })),
      ...data.tasks
        .filter((t) => t.due?.slice(0, 10) === date && !hidden.has(t.listId))
        .map((t) => ({
          kind: "task",
          id: t.id,
          group: t.listId,
          title: t.title,
          date,
          completed: t.status === "completed",
        })),
    ];
    for (const e of entries) {
      const b = document.createElement("button");
      b.className = "item " + e.kind;
      b.textContent =
        (e.completed ? "✓ " : "") +
        (data.settings?.privacy ? "일정 있음" : e.title);
      const writable=e.kind==="task"||["owner","writer"].includes(data.calendars.find(c=>c.id===e.group)?.accessRole)
      const pending=(data.queue||[]).some(q=>q.id===e.id&&q.group===e.group&&q.kind===e.kind)
      b.draggable = writable&&!pending
      b.disabled = !writable||pending
      if(e.completed)b.classList.add("completed")
      b.onclick = () => open(e);
      b.ondragstart = (ev) => {
        dragging = e;
        ev.dataTransfer.setData("application/x-calendar-local", "move");
      };
      b.ondragend = () => (dragging = null);
      if(e.kind==="task"){
        const row=document.createElement("div"),check=document.createElement("input")
        row.className="task-row";check.type="checkbox";check.checked=e.completed;check.disabled=pending
        check.setAttribute("aria-label","할 일 완료 상태 변경")
        check.onchange=()=>{check.disabled=true;run(()=>api.edit({...e,completed:check.checked})).finally(()=>render())}
        row.append(check,b);cell.append(row)
      }else cell.append(b);
    }
    cell.ondblclick = (ev) => {
      if (ev.target.closest("button,input")) return;
      if(!data.connected&&!data.signedIn){if(data.loginAvailable!==false)run(api.login);else status("로그인 지원 배포본이 필요합니다.");return;}
      open({ date, kind: "event", title: "" });
    };
    cell.ondragover = (e) => e.preventDefault();
    cell.ondrop = (e) => {
      e.preventDefault();
      const x = dragging;
      dragging = null;
      if (
        x?.id &&
        e.dataTransfer.types.includes("application/x-calendar-local")
      )
        run(() => api.edit({ ...x, date }));
    };
    $("grid").append(cell);
  }
}
function groups() {
  const task = $("kind").value === "task";
  $("date").required=!task;
  $("group").replaceChildren();
  for (const c of task
    ? data.lists
    : data.calendars.filter((c) =>
        ["owner", "writer"].includes(c.accessRole),
      )) {
    const o = document.createElement("option");
    o.value = c.id;
    o.textContent = c.summary || c.title;
    $("group").append(o);
  }
}
function open(e) {
  editing = e;
  $("kind").value = e.kind;
  $("kind").disabled = !!e.id;
  groups();
  if (e.group) $("group").value = e.group;
  $("group").disabled = !!e.id;
  $("title").value = e.title;
  $("date").value = e.date;
  $("completed").checked = !!e.completed;
  $("remove").hidden = !e.id;
  $("editor").showModal();
}
function payload() {
  return {
    ...editing,
    kind: $("kind").value,
    group: $("group").value,
    title: $("title").value,
    date: $("date").value,
    completed: $("completed").checked,
  };
}
$("kind").onchange = groups;
$("editForm").onsubmit = (e) => {
  e.preventDefault();
  $("editor").close();
  run(() => api.edit(payload()));
};
$("remove").onclick = () => {
  if (confirm("삭제하시겠습니까?")) {
    $("editor").close();
    run(() => api.edit({ ...payload(), remove: true }));
  }
};
$("cancel").onclick = () => $("editor").close();
for (const day of ["일", "월", "화", "수", "목", "금", "토"]) {
  const s = document.createElement("span");
  s.textContent = day;
  $("week").append(s);
}
$("prev").onclick = () => {
  month = new Date(month.getFullYear(), month.getMonth() - 1, 1);
  render();
};
$("next").onclick = () => {
  month = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  render();
};
$("today").onclick = () => {
  month = new Date();
  render();
};
$("sync").onclick = () => run(api.sync);
$("hide").onclick = api.hide;
$("settings").onclick = async () => {
  const current=await api.data()
  $("startup").checked=!!current.startup
  $("opacity").value=Math.round(current.settings.opacity*100)
  $("privacy").checked = current.settings.privacy;
  $("logout").hidden = !(data.signedIn||data.connected);
  $("login").disabled = data.connected || data.loginAvailable===false;
  $("filters").replaceChildren();
  for (const [i, q] of (data.queue || []).entries()) {
    const b = document.createElement("button");
    b.disabled = !q.conflict;
    b.textContent =
      (q.conflict ? "충돌: " : "미전송: ") +
      (data.settings.privacy ? "항목" : q.title);
    b.onclick = () => {
      if (
        q.conflict &&
        q.id &&
        confirm("현재 Google 저장본과 비교하시겠습니까?")
      )
        run(() => api.resolve(q.op, true));
      else if (
        q.conflict &&
        confirm("Google에서 결과를 확인하셨나요? 대기 기록을 정리할까요?")
      )
        run(() => api.resolve(q.op, false));
    };
    $("filters").append(b);
  }
  for (const t of data.tasks.filter((t) => !t.due)) {
    const b = document.createElement("button");
    b.textContent = "기한 없음: " + (data.settings.privacy ? "할 일" : t.title);
    b.onclick = () => {
      $("prefs").close();
      open({
        kind: "task",
        id: t.id,
        group: t.listId,
        title: t.title,
        date: "",
        completed: t.status === "completed",
      });
    };
    $("filters").append(b);
  }
  for (const c of [...data.calendars, ...data.lists]) {
    const l = document.createElement("label"),
      i = document.createElement("input");
    i.type = "checkbox";
    i.checked = !hidden.has(c.id);
    i.onchange = () => {
      i.checked ? hidden.delete(c.id) : hidden.add(c.id);
      render();
    };
    l.append(i, document.createTextNode(c.summary || c.title));
    $("filters").append(l);
  }
  $("monitor").replaceChildren();
  for (const d of await api.monitors()) {
    const o = document.createElement("option");
    o.value = d.id;
    o.textContent = d.label || d.id;
    $("monitor").append(o);
  }
  $("prefs").showModal();
};
$("closePrefs").onclick = () => $("prefs").close();
$("login").onclick = () => {$("prefs").close();run(api.login)}
$("connect").onclick = () => run(api.login)
$("opacity").oninput = () => document.documentElement.style.setProperty("--bg-opacity",String(Number($("opacity").value)/100))
$("opacity").onchange = () => run(()=>api.settings({opacity:Number($("opacity").value)/100}))
$("startup").onchange = () => api.settings({ startup: $("startup").checked });
$("monitor").onchange = () =>
  api.settings({ monitor: Number($("monitor").value) });
$("lock").onclick = () => {
  $("prefs").close();
  api.settings({ lock: true });
};
api.onData((d) => {
  data = d;
  render();
});
run(api.data);

$("logout").onclick = () => {
  $("prefs").close();
  run(api.logout);
};
$("privacy").onchange = () =>
  run(async () => {
    await api.settings({ privacy: $("privacy").checked });
    $("prefs").close();
    return api.data();
  });
