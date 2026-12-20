const fs = require("node:fs");
const dst = "dist/GoogleDesktopCalendar";
const app = dst + "/resources/app";
const runtime = "node_modules/electron/dist";
if (
  !fs.existsSync(runtime + "/electron.exe") ||
  fs.readFileSync(runtime + "/version", "utf8").trim() !== "45.8.2"
)
  throw Error("Windows x64 Electron 45.8.2 required");
if (fs.existsSync(dst))
  throw Error("Move the previous dist/GoogleDesktopCalendar first");
fs.cpSync(runtime, dst, { recursive: true });
fs.rmSync(dst + "/resources/default_app.asar", { force: true });
fs.renameSync(dst + "/electron.exe", dst + "/GoogleDesktopCalendar.exe");
fs.mkdirSync(app, { recursive: true });
fs.cpSync("src", app + "/src", { recursive: true });
fs.copyFileSync("package.json", app + "/package.json");
fs.copyFileSync("README.md", dst + "/README.md");
for(const lang of fs.readdirSync(dst+'/locales')){
 if(lang.endsWith('.pak')&&!['ko.pak','en-US.pak'].includes(lang))fs.unlinkSync(dst+'/locales/'+lang)
}
fs.copyFileSync('Check-Windows.cmd',dst+'/Check-Windows.cmd')
