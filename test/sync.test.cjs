const test=require("node:test"),assert=require("node:assert/strict")
const {send,pages,calendarSnapshot,taskSnapshot,C,T,eventBody}=require("../src/sync.cjs")
const {operation,flush}=require("../src/policy.cjs")
const {validate}=require("../src/oauth-config.cjs")
const state=()=>({owner:"mock",queue:[],calendars:[{id:"c",accessRole:"writer"}],lists:[{id:"t"}],events:[],tasks:[]})
test("paginated remote list and deletion filtering",async()=>{
 let count=0
 const api=async url=>{count++;return new URL(url).searchParams.has("pageToken")?{items:[{id:"2",title:"second"},{id:"3",deleted:true}]}:{items:[{id:"1",title:"first"}],nextPageToken:"next"}}
 const rows=await taskSnapshot(api,[{id:"t"}])
 assert.equal(count,2);assert.deepEqual(rows.map(r=>r.id),["1","2"])
})
test("calendar pull filters cancelled from remote",async()=>{
 const rows=await calendarSnapshot(async()=>({items:[{id:"a",start:{date:"2026-12-01"},end:{date:"2026-12-02"}},{id:"b",status:"cancelled",start:{},end:{}}]}),state().calendars,"singleEvents=true")
 assert.deepEqual(rows.map(r=>r.id),["a"])
})
test("mock Calendar create pull update delete roundtrip",async()=>{
 const s=state()
 let remote=new Map(),version=0
 const api=async(url,method="GET",body,etag)=>{
 const p=new URL(url).pathname, id=p.split("/").at(-1)
 if(method==="GET"&&id==="events")return {items:[...remote.values()]}
 if(method==="GET")return remote.get(id)
 if(method==="POST"){const x={...body,etag:String(++version)};remote.set(x.id,x);return x}
 assert.equal(etag,remote.get(id).etag)
 if(method==="DELETE"){remote.delete(id);return null}
 const x={...remote.get(id),...body,etag:String(++version)};remote.set(id,x);return x
 }
 let q=operation({kind:"event",group:"c",title:"new",date:"2026-12-01"},s)
 s.queue.push(q);await flush(s,()=>{},x=>send(api,s,x))
 s.events=await calendarSnapshot(api,s.calendars,"")
 assert.equal(s.events[0].id,q.op)
 q=operation({kind:"event",group:"c",id:q.op,title:"moved",date:"2026-12-03"},s);await send(api,s,q)
 s.events=await calendarSnapshot(api,s.calendars,"");assert.equal(s.events[0].start.date,"2026-12-03")
 await send(api,s,operation({kind:"event",group:"c",id:q.id,title:"moved",date:"2026-12-03",remove:true},s))
 assert.equal((await calendarSnapshot(api,s.calendars,"")).length,0)
})
test("mock Tasks create complete reopen delete (no due date)",async()=>{
 const s=state();let remote,version=0
 const api=async(url,method="GET",body,etag)=>{
  if(method==="GET")return new URL(url).pathname.endsWith("/tasks")?{items:remote?[remote]:[]}:remote
  if(method==="POST")return remote={id:"task-1",...body,etag:String(++version)}
  assert.equal(etag,remote.etag)
  if(method==="DELETE"){remote=null;return null}
  return remote={...remote,...body,etag:String(++version)}
 }
 const x={kind:"task",group:"t",title:"todo",date:"",completed:false}
 await send(api,s,operation(x,s));s.tasks=await taskSnapshot(api,s.lists);assert.equal(s.tasks[0].due,null)
 for(const completed of [true,false]){
  await send(api,s,operation({...x,id:"task-1",completed},s));s.tasks=await taskSnapshot(api,s.lists)
  assert.equal(s.tasks[0].status,completed?"completed":"needsAction");assert.equal(s.tasks[0].due,null)
 }
 await send(api,s,operation({...x,id:"task-1",remove:true},s));assert.equal((await taskSnapshot(api,s.lists)).length,0)
})
test("fresh remote ETag blocks write",async()=>{
 const s=state();let writes=0
 await assert.rejects(send(async(url,method="GET")=>{if(method!=="GET")writes++;return {etag:"new"}},s,{kind:"task",group:"t",id:"a",originalEtag:"old"}),{status:412})
 assert.equal(writes,0)
})
test("event retry duplicate id reconciles identical remote",async()=>{
 const q={kind:"event",group:"c",title:"x",date:"2026-12-01",op:"abcdef"}
 const body=eventBody(q)
 assert.deepEqual(await send(async(url,method)=>{if(method==="POST")throw {status:409};return body},state(),q),body)
})
test("all-day event keeps exclusive end",()=>assert.deepEqual(eventBody({title:"new",date:"2026-12-10"},{start:{date:"2026-12-01"},end:{date:"2026-12-04"}}).end,{date:"2026-12-13"}))
test("invalid OAuth settings fail closed",()=>{assert.throws(()=>validate({client_id:"bad",client_secret:"fake"}));assert.throws(()=>validate({installed:{client_id:"demo.apps.googleusercontent.com"}}))})
