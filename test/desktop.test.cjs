const test=require("node:test"),assert=require("node:assert/strict")
const {createDesktopController}=require("../src/desktop-controller.cjs")
function rig(attach){
 const log=[]
 const controller=createDesktopController({hide:()=>log.push("hide"),show:()=>log.push("show"),attach,onStatus:s=>log.push(s)})
 return {log,controller}
}
test("never displays a top-level window before attachment",async()=>{
 let done;const {controller,log}=rig(()=>new Promise(r=>done=r))
 const job=controller.display({})
 await Promise.resolve()
 assert.deepEqual(log,["hide","attaching"])
 done()
 assert.equal(await job,true);assert.deepEqual(log,["hide","attaching","show","attached"])
})
test("attach failure keeps calendar hidden",async()=>{
 const {controller,log}=rig(async()=>{throw Error("host unavailable")})
 assert.equal(await controller.display({}),false)
 assert.deepEqual(log,["hide","attaching","hide","failed"])
})
test("hide while native attachment is pending cannot reveal calendar",async()=>{
 let done;const {controller,log}=rig(()=>new Promise(r=>done=r))
 const job=controller.display({});await Promise.resolve()
 controller.hide();done();assert.equal(await job,false)
 assert.ok(!log.includes("show"));assert.equal(log.at(-1),"hidden")
})
test("a second show request supersedes previous attachment",async()=>{
 let done;let count=0;const {controller,log}=rig(()=>{if(++count===1)return new Promise(r=>done=r)})
 const first=controller.display({});await Promise.resolve()
 const second=controller.display({});done();assert.equal(await first,false);assert.equal(await second,true)
 assert.equal(log.filter(x=>x==="show").length,1)
})
