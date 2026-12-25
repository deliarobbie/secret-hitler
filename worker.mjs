import {DurableObject} from 'cloudflare:workers'
import {createRoom} from './room.mjs'
import {configured,exchange,identify,JoinError} from './identity.mjs'

const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store'}})
const fail=(error,status)=>json({error},status)
export default {
  async fetch(req,env){
    const path=new URL(req.url).pathname
    if(req.method==='GET'&&path.startsWith('/api/avatar/')){
      const image=path.slice('/api/avatar/'.length)
      if(!/^(?:avatars\/\d{1,22}\/(?:a_)?[a-f0-9]{32}|embed\/avatars\/[0-5])\.png$/.test(image))return fail('Unknown avatar.',404)
      try{
        const response=await fetch('https://cdn.discordapp.com/'+image+'?size=128',{
          redirect:'manual',signal:AbortSignal.timeout(5000)
        })
        if(!response.ok||response.headers.get('content-type')?.split(';')[0]!=='image/png')return fail('Avatar unavailable.',404)
        return new Response(response.body,{headers:{'Content-Type':'image/png','Cache-Control':'private, max-age=300','X-Content-Type-Options':'nosniff'}})
      }catch{return fail('Avatar unavailable.',502)}
    }
    const ready=configured(env)
    if(path==='/api/config'&&req.method==='GET')return json({ready,client_id:env.DISCORD_CLIENT_ID,testPlayers:env.TEST_PLAYERS==='true'})
    if(!['/room','/api/token','/api/join'].includes(path))return fail('Unknown route.',404)
    if(!ready)return fail('Configure Discord credentials in Cloudflare.',503)
    if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>4096)return fail('Invalid request.',400)
    const body=await req.json().catch(()=>null)
    if(!body)return fail('Invalid JSON.',400)
    try{
      if(path==='/api/token'){
        if(typeof body.code!=='string'||!body.code||body.code.length>1024)return fail('Invalid authorization code.',400)
        const access_token=await exchange(body.code,env)
        return access_token?json({access_token}):fail('Discord authorization failed. Check OAuth2 credentials.',401)
      }
      const {instance,token,action,value}=body
      if(typeof instance!=='string'||!/^[-\w:]{1,180}$/.test(instance))return fail('Invalid activity instance.',400)
      const stub=env.ROOMS.getByName(env.DISCORD_CLIENT_ID+':'+instance)
      if(path==='/api/join'){
        if(typeof body.access!=='string'||!body.access)return fail('Sign in through Discord.',401)
        const user=await identify(instance,body.access,env)
        const result=await stub.join(user)
        return json(result,result.error?409:200)
      }
      if(typeof token!=='string'||!/^[-a-f0-9]{36}$/.test(token))return fail('Invalid session.',401)
      const result=await stub.act(token,action,value)
      return json(result,result.expired?401:result.error?400:200)
    }catch(error){
      if(error instanceof JoinError)return fail(error.message,403)
      return fail('The Activity service is unavailable. Retry shortly.',502)
    }
  }
}

export class ActivityRoom extends DurableObject{
  constructor(ctx,env){
    super(ctx,env)
    this.kv=ctx.storage.kv
    const saved=this.kv.get('table')
    this.room=createRoom(saved?.room)
    this.users=saved?.users??new Map()
    this.savedAt=saved?.savedAt??0
  }
  save(){
    const room=this.room.snapshot()
    for(const [id,user] of this.users){
      if(!room.people.some(p=>p.token===user.seat))this.users.delete(id)
    }
    this.savedAt=Date.now()
    this.kv.put('table',{room,users:this.users,savedAt:this.savedAt})
  }
  async join(user){
    const seat=this.users.get(user.id)?.seat??crypto.randomUUID()
    try{this.room.update({token:seat,action:'sync'},user)}
    catch(e){return {error:e.message}}
    const token=crypto.randomUUID()
    this.users.set(user.id,{seat,token,expires:Date.now()+4*3600000})
    this.save()
    await this.ctx.storage.setAlarm(Date.now()+120000)
    return {token}
  }
  act(token,action,value){
    const user=[...this.users.values()].find(u=>u.token===token)
    if(!user||user.expires<=Date.now())return {expired:true,error:'Session expired. Reopen the Activity in Discord.'}
    if(action==='rename'||action==='leave'||(['add','remove'].includes(action)&&this.env.TEST_PLAYERS!=='true'))return {error:'This action is disabled in Discord.'}
    try{
      const before=this.room.snapshot().game
      const turn=before?.turn, votes=before?.votes?.size
      const result=this.room.update({token:user.seat,action,value})
      if(action!=='sync'||turn!==result.game?.turn||votes!==before?.votes?.size||Date.now()-this.savedAt>8000)this.save()
      return result
    }catch(e){return {error:e.message}}
  }
  async alarm(){
    const expires=this.savedAt+120000
    if(Date.now()<expires){await this.ctx.storage.setAlarm(expires);return}
    this.room=createRoom()
    this.users.clear()
    this.kv.delete('table')
  }
}

