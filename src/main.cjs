const {
  app,
  BrowserWindow,
  ipcMain,
  Tray,
  Menu,
  screen,
  safeStorage,
  shell,
  Notification,
  nativeImage,
} = require("electron");
const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const http = require("node:http");
const diagnostic=process.argv.includes('--calendar-check')
if(diagnostic){
 app.setPath('userData',fs.mkdtempSync(path.join(app.getPath('temp'),'calendar-test-')))
 setTimeout(()=>app.exit(9),30000)
}
app.commandLine.appendSwitch('lang','ko')
app.on('before-quit',()=>{app.quitting=true})
const fit=require('./bounds.cjs')
const areas=()=>[screen.getPrimaryDisplay().workArea,...screen.getAllDisplays().map(d=>d.workArea)]
const google=require("./sync.cjs")
const {readConfig}=require("./oauth-config.cjs")
let readyConfig=null,authExpired=false,tokenExpiry=0,syncScheduled=false
let desktopController, desktopWanted=false;
let db,
  win,
  tray,
  store,
  token,
  refresh,
  config,
  busy = false;
const root = () => app.getPath("userData");
const file = () => path.join(root(), "cache.json");
const { operation, flush } = require("./policy.cjs");
function save() {
  db.save({ store, refresh, config });
}
function blank() {
  return {
    events: [],
    tasks: [],
    calendars: [],
    lists: [],
    settings: { opacity: 0.7, privacy: true },
    notified: [],
    queue: [],
  };
}
function load() {
  const a = db.load();
  refresh = a?.refresh;
  config = a?.config;
  return a?.store || blank();
}
let chain = Promise.resolve();
function serial(fn) {
  const r = chain.then(fn);
  chain = r.catch(() => {});
  return r;
}
const legacy = () =>
  [root(), path.join(app.getPath("appData"), "Google Desktop Calendar")].some(
    (dir) =>
      ["calendar.sqlite", "oauth.json", "token", "cache.json"].some((f) =>
        fs.existsSync(path.join(dir, f)),
      ),
  );
function view() {
  const pick = (x, keys) =>
    Object.fromEntries(keys.split(" ").map((k) => [k, x[k]]));
  return {
    ...pick(store, "settings notice desktopError lastSync calendarSync taskSync"),
    loginAvailable:!!readyConfig, reauth:authExpired,
    events: store.events.map((x) => pick(x, "id summary start end calendarId")),
    tasks: store.tasks.map((x) => pick(x, "id title due status listId")),
    calendars: store.calendars.map((x) => pick(x, "id summary accessRole")),
    lists: store.lists.map((x) => pick(x, "id title")),
    holidays: (store.holidays || []).map((x) => pick(x, "start summary")),
    queue: store.queue.map((x) => pick(x, "id op title conflict group kind")),
    connected: !!refresh && !authExpired, signedIn:!!refresh,
    legacy: legacy(),
  };
}
function publish() {
  win.webContents.send("data", view());
  return view();
}
const { dialog, powerMonitor } = require("electron");
function confirm(message) {
  return (
    dialog.showMessageBoxSync(win, {
      type: "warning",
      message,
      buttons: ["취소", "확인"],
      defaultId: 0,
      cancelId: 0,
    }) === 1
  );
}
async function logout() {
  if (
    !confirm(
      "연결을 해제하고 이 PC의 v0.3 캐시와 미전송 " +
        store.queue.length +
        "건을 삭제할까요?",
    )
  )
    return view();
  let failed = false;
  try {
    if (refresh)
      failed = !(
        await fetch("https://oauth2.googleapis.com/revoke", {
          method: "POST",
          body: new URLSearchParams({ token: refresh }),
          signal: AbortSignal.timeout(10000),
        })
      ).ok;
  } catch {
    failed = true;
  }
  db.clear();
  const settings=store.settings;
  store = blank();
  store.settings=settings;
  refresh = token = undefined; config=readyConfig; authExpired=false; tokenExpiry=0;
  // The app registration identifies the installation. Keep it encrypted for a future login.
  // The account token, owner, cached events and tasks have been cleared.
  save();
  win.webContents.reload();
  if (failed)
    dialog.showErrorBox(
      "로컬 연결만 해제됨",
      "Google 계정 설정에서 앱 권한도 삭제하세요.",
    );
  return view();
}
const { execFile } = require("node:child_process");
const {createDesktopController}=require("./desktop-controller.cjs")
function attachDesktop(bounds){
  return new Promise((resolve,reject)=>{
    if(process.platform!=="win32")return reject(Error("Windows required"))
    const helper=path.join(__dirname,"desktop.ps1")
    try{
      if(crypto.createHash("sha256").update(fs.readFileSync(helper)).digest("hex")!=="257f8bfbde0ee7d0a8039174578b5c36b2204dd59303aedb3bdc1408c38f2432")return reject(Error("Desktop helper integrity check failed"))
      const h=win.getNativeWindowHandle().readBigUInt64LE()
      const r=screen.dipToScreenRect(null,bounds)
      execFile(path.join(process.env.SystemRoot,"System32","WindowsPowerShell","v1.0","powershell.exe"),
        ["-NoProfile","-NonInteractive","-File",helper,"-Handle",String(h),"-X",String(r.x),"-Y",String(r.y),"-Width",String(r.width),"-Height",String(r.height)],
        {windowsHide:true,timeout:15000},(err,stdout)=>{
          if(err||!stdout.includes("DESKTOP_ATTACHED"))reject(Error("Desktop attachment failed"))
          else resolve()
        })
    }catch(e){reject(e)}
  })
}
function displayDesktop(bounds=fit(store.settings.bounds,areas())){
  desktopWanted=true
  store.settings.bounds=bounds
  return desktopController.display(bounds)
}
function hideDesktop(){
  desktopWanted=false
  desktopController?.hide()
}
function resizeDesktop(bounds){
  store.settings.bounds=bounds
  if(desktopWanted)displayDesktop(bounds)
  save()
}
async function exchange(params) {
  const r = await fetch("https://oauth2.googleapis.com/token", {
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    method: "POST",
    body: new URLSearchParams({
      ...params,
      client_id: config.client_id,
      ...(config.client_secret ? { client_secret: config.client_secret } : {}),
    }),
  });
  if (!r.ok) { const e=await r.json().catch(()=>({})); if(e.error==="invalid_grant" && params.grant_type==="refresh_token"){authExpired=true;token=undefined;throw Object.assign(Error("Google 재로그인 필요"),{status:401})} throw Object.assign(Error("Google 인증 실패"),{status:r.status}) }
  const t = await r.json();
  token = t.access_token; tokenExpiry=Date.now()+Math.max(0,(t.expires_in||3600)-60)*1000;
  if (t.refresh_token) {
    refresh = t.refresh_token;
    if (!safeStorage.isEncryptionAvailable())
      throw Error("보안 저장소 사용 불가");
  }
  return token;
}
async function login() {
  if (refresh && !authExpired) throw Error("이미 로그인됨");
  if (!readyConfig) throw Error("이 빌드에는 Google 로그인 등록 정보가 없습니다. 배포자에게 로그인 설정이 포함된 빌드를 요청하세요.");
  const previous={config,refresh,token,tokenExpiry,authExpired}; const previousOwner=store.owner
  config=readyConfig;
  try {
  const verifier = crypto.randomBytes(48).toString("base64url"),
    state = crypto.randomBytes(24).toString("hex");
  const server = http.createServer();
  await new Promise((r, reject) =>
    server.once("error", reject).listen(0, "127.0.0.1", r),
  );
  const redirect = `http://127.0.0.1:${server.address().port}`;
  try {
    const code = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("인증 시간 초과")), 180000);
      server.once("close",()=>clearTimeout(timer));
      server.on("request", (req, res) => {
        if (req.method !== "GET" || !req.url.startsWith("/?")) {
          res.writeHead(400);
          res.end();
          return;
        }
        const u = new URL(req.url, redirect);
        if (
          u.searchParams.get("state") !== state
        ) {
          res.writeHead(400);
          res.end("Invalid callback");
          return;
        }
        clearTimeout(timer);
        if(!u.searchParams.get("code")){res.end("Login cancelled");reject(Error("Google 로그인 취소"));return;}
        res.end("Login complete. Close this tab.");
        resolve(u.searchParams.get("code"));
      });
      shell
        .openExternal(
          "https://accounts.google.com/o/oauth2/v2/auth?" +
            new URLSearchParams({
              client_id: config.client_id,
              redirect_uri: redirect,
              response_type: "code",
              scope:
                "https://www.googleapis.com/auth/calendar.calendarlist.readonly https://www.googleapis.com/auth/calendar.events https://www.googleapis.com/auth/tasks",
              access_type: "offline",
              prompt: "consent select_account",
              state,
              code_challenge: crypto
                .createHash("sha256")
                .update(verifier)
                .digest("base64url"),
              code_challenge_method: "S256",
            }),
        )
        .catch(e=>{clearTimeout(timer);reject(e)});
    });
    refresh=undefined; authExpired=false;
    await exchange({
      code,
      code_verifier: verifier,
      redirect_uri: redirect,
      grant_type: "authorization_code",
    });
  } finally {
    server.close();
  }
  if (!refresh) {
    token = undefined;
    throw Error("재인증 필요");
  }
  const lists=await google.pages(api,google.C+"/users/me/calendarList")
  const owner=lists.find(c=>c.primary)?.id
  if(!owner||store.owner&&owner!==store.owner)throw Error("기존 계정으로 로그인하거나 로그아웃 후 계정을 변경하세요.")
  store.owner=owner; authExpired=false; save()
  } catch(e){({config,refresh,token,tokenExpiry,authExpired}=previous);store.owner=previousOwner;throw e}
  return background();
}
async function api(url, method = "GET", body, etag) {
  if(authExpired && !token)throw Object.assign(Error("Google 재로그인 필요"),{status:401})
  if (!token || Date.now()>=tokenExpiry) {
    if (!refresh) throw Error("Google 연결 필요");
    await exchange({ refresh_token: refresh, grant_type: "refresh_token" }); save();
  }
  const call = () =>
    fetch(url, {
      signal: AbortSignal.timeout(15000),
      redirect: "error",
      method,
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
        ...(etag ? { "If-Match": etag } : {}),
      },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
  let r = await call();
  if (r.status === 401 && refresh) {
    await exchange({ refresh_token: refresh, grant_type: "refresh_token" }); save();
    r = await call();
  }
  if (!r.ok)
    throw Object.assign(Error("Google API 오류 " + r.status), {
      status: r.status,
    });
  return r.status === 204 ? null : r.json();
}
async function sync() {
  if (busy || !refresh || authExpired) return view();
  busy=true;
  try {
    const {C,T}=google
    const calendars=await google.pages(api,C+"/users/me/calendarList")
    const primary=calendars.find(c=>c.primary)?.id
    if(!primary||store.owner&&store.owner!==primary)throw Error("계정 확인 실패")
    store.owner=primary;store.calendars=calendars
    let lists
    try{lists=await google.pages(api,T+"/users/@me/lists");store.lists=lists}
    catch{store.taskSync={ok:false,error:"목록 조회 실패"}}
    if(lists)await flush(store,save,x=>google.send(api,store,x))
    else if(store.queue[0]?.kind==="event")await flush(store,save,x=>x.kind==="task"?Promise.reject({status:429}):google.send(api,store,x))
    const now=new Date(),a=new Date(now.getFullYear()-1,0,1),b=new Date(now.getFullYear()+2,0,1)
    const range=new URLSearchParams({singleEvents:"true",timeMin:a.toISOString(),timeMax:b.toISOString()})
    try{
      store.events=await google.calendarSnapshot(api,calendars,range)
      store.calendarSync={ok:true,at:new Date().toISOString()}
    }catch{store.calendarSync={ok:false,error:"일정 조회 실패"}}
    if(lists)try{
      store.tasks=await google.taskSnapshot(api,lists)
      store.taskSync={ok:true,at:new Date().toISOString()}
    }catch{store.taskSync={ok:false,error:"할 일 조회 실패"}}
    if(!store.holidayUpdated||Date.now()-Date.parse(store.holidayUpdated)>86400000){
      try{store.holidays=await google.pages(api,C+"/calendars/"+encodeURIComponent("ko.south_korea#holiday@group.v.calendar.google.com")+"/events?"+range);store.holidayUpdated=new Date().toISOString()}catch{}
    }
    if(store.calendarSync.ok&&store.taskSync.ok)store.lastSync=new Date().toISOString()
    store.notice=authExpired?"Google 재로그인 필요":""
    store.notified=store.notified.slice(-500);save();return publish()
  }finally{busy=false}
}
async function enqueue(x) {
  if (!refresh || !store.owner) throw Error("계정 연결 필요");
  const q = operation(x, store);
  if (q.remove && !confirm("선택한 항목을 Google에서도 삭제할까요?"))
    return view();
  store.queue.push(q);
  try {
    save();
  } catch {
    store.queue.pop();
    throw Error("저장 실패");
  }
  publish();
  return background();
}
async function background() {
  try {
    return await sync();
  } catch {
    store.notice = authExpired ? "Google 재로그인 필요" : "동기화 실패 · 연결 및 권한 확인";
    store.calendarSync={ok:false,error:store.notice};store.taskSync={ok:false,error:store.notice};
    return publish();
  }
}
function resolve(op, retry) {
  const q = store.queue.find((q) => q.op === op);
  if (!q || !q.conflict) return view();
  if (retry) {
    if (!q.id)
      throw Error("Google에서 생성 여부를 확인하고 대기 항목을 정리하세요.");
    const remote = (q.kind === "task" ? store.tasks : store.events).find(
      (e) => e.id === q.id && (e.listId || e.calendarId) === q.group,
    );
    if (
      !remote?.etag ||
      !confirm(
        "Google 저장본 " +
          (remote.summary || remote.title || "") +
          " / 내 변경 " +
          q.title +
          " · 현재 저장본에 내 변경을 적용할까요?",
      )
    )
      return view();
    q.originalEtag = remote.etag;
    q.conflict = q.sending = false;
  } else if (confirm("Google에 먼저 확인하세요. 보류된 변경을 폐기할까요?"))
    store.queue.splice(store.queue.indexOf(q), 1);
  save();
  return publish();
}
function create() {
  win = new BrowserWindow({
    ...fit(store.settings.bounds,areas()),
    minWidth: 600, minHeight: 380,
    show: false,
    alwaysOnTop: false,
    frame: false,
    transparent: true,
    skipTaskbar: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  win.setContentProtection(true);
  win.setOpacity(1);
  desktopController=createDesktopController({
    hide:()=>{if(!win.isDestroyed())win.hide()},
    show:()=>{if(!win.isDestroyed())win.showInactive()},
    attach:attachDesktop,
    onStatus:status=>{
      store.desktopError=status==="failed"?"바탕화면 연결 실패 · 달력 숨김 (트레이에서 다시 시도)":""
      if(status==="failed")desktopWanted=false
      if(tray&&!tray.isDestroyed())tray.setToolTip(store.desktopError||"Google Desktop Calendar")
      if(!win.isDestroyed())publish()
    }
  })
  if(!diagnostic)win.once("ready-to-show",()=>displayDesktop())

  let pending
  const remember=()=>{
    clearTimeout(pending)
    if(!win.isVisible())return
    store.settings.bounds=win.getBounds()
    pending=setTimeout(save,400)
  }
  win.on("move",remember)
  win.on("resize",remember)
  if(diagnostic)win.webContents.once('did-finish-load',async()=>{
    try{
      const probe=crypto.randomUUID()
      db.save({probe})
      if(db.load()?.probe!==probe)throw Error()
      db.clear()
      const ok=await win.webContents.executeJavaScript(`(async()=>{
        const state=await window.calendar.data()
        const monitors=await window.calendar.monitors()
        document.getElementById('today').click()
        return !state.connected&&monitors.length>0&&document.querySelectorAll('.day').length===42
      })()`)
      app.exit(ok&&!tray.isDestroyed()?0:4)
    }catch{app.exit(5)}
  })
  win.loadFile(path.join(__dirname, "index.html"));
  win.webContents.session.setPermissionRequestHandler((_w, _p, cb) =>
    cb(false),
  );
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.on("close", (e) => {
    if (!app.quitting) {
      e.preventDefault();
      hideDesktop();
    }
  });
}
if (!app.requestSingleInstanceLock()) app.quit();
else
  app
    .whenReady()
    .then(() => {
      db = require("./local.cjs").open(
        path.join(root(), "personal-v3.sqlite"),
        safeStorage,
      );
      store = load();
      store.calendarSync=null;store.taskSync=null;
      try{readyConfig=readConfig(config)}catch{store.notice="OAuth 구성 확인 필요"}
      if (
        store.lastSync &&
        Date.now() - Date.parse(store.lastSync) > 90 * 86400000 &&
        !store.queue.length
      ) {
        store.events = [];
        store.tasks = [];
        store.holidays = [];
        store.calendars = [];
        store.lists = [];
        store.notified = [];
        save();
      }
      powerMonitor.on("lock-screen", () => {
        hideDesktop();
        store.settings.privacy = true;
        save();
        win.webContents.reload();
      });
      create();
      app.on("second-instance", () => displayDesktop());
      const bitmap = Buffer.alloc(16 * 16 * 4);
      for (let y = 0; y < 16; y++)
        for (let x = 0; x < 16; x++)
          bitmap.writeUInt32LE(
            y < 5 ||
              x === 0 ||
              x === 15 ||
              y === 15 ||
              ((y === 8 || y === 11) && x % 4 === 0)
              ? 0xff2460ad
              : 0xffffffff,
            (y * 16 + x) * 4,
          );
      tray = new Tray(
        nativeImage.createFromBitmap(bitmap, { width: 16, height: 16 }),
      );
      tray.setToolTip("Google Desktop Calendar");
      tray.setContextMenu(
        Menu.buildFromTemplate([
          { label: "바탕화면 달력 표시 / 다시 연결", click: () => displayDesktop() },
          { label: "달력 숨기기", click: () => hideDesktop() },
          { label: "잠금 해제", click: () => win.setIgnoreMouseEvents(false) },
          {
            label: "종료",
            click: () => {
              app.quitting = true;
              app.quit();
            },
          },
        ]),
      );
      tray.on("double-click", () => displayDesktop());
      for(const event of ['display-removed','display-metrics-changed'])
        screen.on(event,()=>resizeDesktop(fit(store.settings.bounds,areas())))
      const handlers = {
        resolve,
        logout,
        data: ()=>({...view(),startup:app.getLoginItemSettings().openAtLogin}),
        login,
        sync: background,
        edit: enqueue,
        settings: (_, s) => {
          if (typeof s.privacy === "boolean")
            store.settings.privacy = s.privacy;
          if (
            typeof s.opacity === "number" &&
            s.opacity >= 0.1 &&
            s.opacity <= 1
          ) {
            store.settings.opacity = s.opacity;
            
          }
          if (typeof s.startup === "boolean")
            app.setLoginItemSettings({ openAtLogin: s.startup });
          if (s.lock === true) win.setIgnoreMouseEvents(true);
          if (s.monitor !== undefined) {
            const d = screen.getAllDisplays().find((d) => d.id === s.monitor);
            if (d) resizeDesktop(d.workArea);
          }
          save();
          return view();
        },
        monitors: () =>
          screen.getAllDisplays().map((d) => ({ id: d.id, label: d.label })),
        hide: () => hideDesktop(),
      };
      for (const [k, fn] of Object.entries(handlers))
        ipcMain.handle(k, (e, ...args) => {
          if (
            e.senderFrame?.url !==
              require("node:url").pathToFileURL(
                path.join(__dirname, "index.html"),
              ).href ||
            e.sender !== win.webContents ||
            e.senderFrame !== win.webContents.mainFrame
          )
            throw Error("Invalid sender");
          if(k==="data"||k==="monitors"||k==="hide")return fn()
          return serial(() =>
            k === "settings" ? fn(e, ...args) : fn(...args),
          );
        });
      setInterval(() => {
        if (refresh && !authExpired && !syncScheduled) { syncScheduled=true;serial(background).finally(()=>syncScheduled=false); }
      }, 60000);
      setInterval(() => {
        for (const e of store.events) {
          if (!e.start?.dateTime || !refresh) continue;
          const diff = Date.parse(e.start.dateTime) - Date.now(),
            key = e.calendarId + e.id + e.start.dateTime;
          if (diff >= 0 && diff <= 600000 && !store.notified.includes(key)) {
            new Notification({
              title: "일정 알림",
              body: "예정된 일정이 있습니다.",
            }).show();
            store.notified.push(key);
            save();
          }
        }
      }, 30000);
      if (refresh && !authExpired && !syncScheduled) { syncScheduled=true;serial(background).finally(()=>syncScheduled=false); }
    })
    .catch(() => {
      if(diagnostic)return app.exit(6)
      dialog.showErrorBox(
        "시작 실패",
        "보안 저장소 또는 앱 시작 오류입니다. 기존 데이터를 덮어쓰지 마세요.",
      );
      app.quit();
    });
