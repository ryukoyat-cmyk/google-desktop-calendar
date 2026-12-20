const C="https://www.googleapis.com/calendar/v3",T="https://tasks.googleapis.com/tasks/v1",enc=encodeURIComponent
const err=(status,message)=>Object.assign(Error(message),{status})
async function pages(api,url){
 const all=[],seen=new Set()
 let next
 do{
  const u=new URL(url)
  if(next)u.searchParams.set("pageToken",next)
  const p=await api(u)
  all.push(...(p.items||[]))
  next=p.nextPageToken
  if(next&&seen.has(next))throw Error("반복 페이지 토큰")
  seen.add(next)
 }while(next)
 return all
}
const day=(d)=>d.date||new Date(d.dateTime).toLocaleDateString("sv-SE")
function eventBody(x,old){
 if(old?.start?.dateTime){
  const delta=(Date.parse(x.date)-Date.parse(day(old.start)))
  const shift=d=>({dateTime:new Date(Date.parse(d.dateTime)+delta).toISOString(),...(d.timeZone?{timeZone:d.timeZone}:{})})
  return {summary:x.title,start:shift(old.start),end:shift(old.end)}
 }
 const duration=old?Date.parse(old.end.date)-Date.parse(old.start.date):86400000
 return {summary:x.title,start:{date:x.date},end:{date:new Date(Date.parse(x.date)+duration).toISOString().slice(0,10)},...(!old?{id:x.op}:{})}
}
async function send(api,store,x){
 const task=x.kind==="task"
 const group=(task?store.lists:store.calendars).find(c=>c.id===x.group)
 if(!group||(!task&&!["owner","writer"].includes(group.accessRole)))throw err(403,"쓰기 권한 없음")
 const base=task?T+"/lists/"+enc(x.group)+"/tasks":C+"/calendars/"+enc(x.group)+"/events"
 let old
 if(x.id){
  old=await api(base+"/"+enc(x.id))
  if(!x.originalEtag||old.etag!==x.originalEtag)throw err(412,"충돌")
 }
 const body=x.remove?undefined:task?{title:x.title,due:x.date?x.date+"T00:00:00.000Z":null,status:x.completed?"completed":"needsAction"}:eventBody(x,old)
 try{return await api(base+(x.id?"/"+enc(x.id):""),x.remove?"DELETE":x.id?"PATCH":"POST",body, x.originalEtag)}
 catch(e){
  if(!task&&!x.id&&e.status===409){
   const existing=await api(base+"/"+enc(x.op))
   if(existing.summary===body.summary&&existing.start?.date===body.start.date&&existing.end?.date===body.end.date)return existing
  }
  throw e
 }
}
async function calendarSnapshot(api,calendars,range){
 const events=[]
 for(const c of calendars){
  if(!["reader","writer","owner","freeBusyReader"].includes(c.accessRole)||c.accessRole==="freeBusyReader")continue
  const rows=await pages(api,C+"/calendars/"+enc(c.id)+"/events?"+range)
  events.push(...rows.filter(e=>e.start&&e.end&&e.status!=="cancelled").map(({id,etag,summary,start,end})=>({id,etag,summary,start,end,calendarId:c.id})))
 }
 return events
}
async function taskSnapshot(api,lists){
 const tasks=[]
 for(const l of lists){
  const rows=await pages(api,T+"/lists/"+enc(l.id)+"/tasks?showCompleted=true&showHidden=true")
  tasks.push(...rows.filter(t=>!t.deleted).map(({id,etag,title,due,status})=>({id,etag,title,due,status,listId:l.id})))
 }
 return tasks
}
module.exports={C,T,pages,send,calendarSnapshot,taskSnapshot,eventBody,day}
