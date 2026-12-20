module.exports=function fit(saved,areas){
 const b=saved||{}
 const a=areas.find(r=>b.x>=r.x&&b.x<r.x+r.width&&b.y>=r.y&&b.y<r.y+r.height)||areas[0]
 const width=Math.min(a.width,Math.max(640,b.width||1050))
 const height=Math.min(a.height,Math.max(420,b.height||700))
 const x=Math.max(a.x,Math.min(b.x??a.x+Math.floor((a.width-width)/2),a.x+a.width-width))
 const y=Math.max(a.y,Math.min(b.y??a.y+Math.floor((a.height-height)/2),a.y+a.height-height))
 return {x,y,width,height}
}
