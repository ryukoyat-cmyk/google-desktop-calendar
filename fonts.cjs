const fs=require("node:fs"),path=require("node:path")
const pkg=path.dirname(require.resolve("@fontsource-variable/noto-sans-kr/package.json"))
const dest="src/fonts"
fs.mkdirSync(dest,{recursive:true})
const css=fs.readFileSync(path.join(pkg,"index.css"),"utf8")
fs.writeFileSync(dest+"/index.css",css.replaceAll("./files/","./"))
for(const file of new Set([...css.matchAll(/\.\/files\/([^)'"]+)/g)].map(m=>m[1])))fs.copyFileSync(path.join(pkg,"files",file),path.join(dest,file))
fs.copyFileSync(path.join(pkg,"LICENSE"),dest+"/LICENSE")
