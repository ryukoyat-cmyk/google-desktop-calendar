// The calendar is hidden before attachment and shown only after a verified success.
// A newer hide/show request invalidates earlier asynchronous results.
function createDesktopController({hide,show,attach,onStatus}){
 let generation=0,tail=Promise.resolve()
 return {
  hide(){generation++;hide();onStatus("hidden")},
  display(bounds){
   const request=++generation
   hide();onStatus("attaching")
   const job=tail.then(async()=>{
    if(request!==generation)return false
    try{
     await attach(bounds)
     if(request!==generation)return false
     show();onStatus("attached");return true
    }catch{
     if(request===generation){hide();onStatus("failed")}
     return false
    }
   })
   tail=job.catch(()=>{})
   return job
  }
 }
}
module.exports={createDesktopController}
