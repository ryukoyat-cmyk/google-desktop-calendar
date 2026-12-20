const fs=require("node:fs"),path=require("node:path")
function validate(c){
 const x=c?.installed||c
 if(!x||typeof x.client_id!=="string"||!/^[\w-]+\.apps\.googleusercontent\.com$/.test(x.client_id)||typeof x.client_secret!=="string"||!x.client_secret)throw Error("개발자용 Desktop OAuth 구성 필요")
 return {client_id:x.client_id,client_secret:x.client_secret}
}
function readConfig(previous){
 if(previous)return validate(previous)
 const filename=process.env.CALENDAR_OAUTH_CONFIG||path.join(__dirname,"oauth.local.json")
 if(!fs.existsSync(filename))return null
 return validate(JSON.parse(fs.readFileSync(filename,"utf8")))
}
module.exports={readConfig,validate}
