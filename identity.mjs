const api='https://discord.com/api/v10'
export function configured(env){
  return /^\d{15,22}$/.test(env.DISCORD_CLIENT_ID)&&!!env.DISCORD_CLIENT_SECRET&&!!env.DISCORD_BOT_TOKEN
}

export async function exchange(code,env,request=fetch){
  const response=await request(api+'/oauth2/token',{
    method:'POST',signal:AbortSignal.timeout(10000),
    body:new URLSearchParams({client_id:env.DISCORD_CLIENT_ID,client_secret:env.DISCORD_CLIENT_SECRET,grant_type:'authorization_code',code})
  })
  if(!response.ok)return null
  const {access_token}=await response.json()
  return access_token
}

export class JoinError extends Error {}

function avatarPath(user){
  if(user.avatar&&/^(?:a_)?[a-f0-9]{32}$/.test(user.avatar)){
    return '/api/avatar/avatars/'+user.id+'/'+user.avatar+'.png'
  }
  const index=Number(user.discriminator)
    ? Number(user.discriminator)%5
    : Number((BigInt(user.id)>>22n)%6n)
  return '/api/avatar/embed/avatars/'+index+'.png'
}

export async function identify(instance,access,env,request=fetch,wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))){
  const app=env.DISCORD_CLIENT_ID
  const auth=await request(api+'/oauth2/@me',{headers:{Authorization:'Bearer '+access},signal:AbortSignal.timeout(9000)})
  if(!auth.ok)throw new JoinError('Discord sign-in check failed (HTTP '+auth.status+'). Reopen the Activity.')
  const {application,user}=await auth.json()
  if(application?.id!==app)throw new JoinError('Discord sign-in belongs to a different application. Check the Application ID.')
  if(!user?.id||!user.username)throw new JoinError('Discord did not return a profile. Authorize the identify permission.')
  const bot=env.DISCORD_BOT_TOKEN.trim().replace(/^Bot\s+/i,'').trim()
  const signal=AbortSignal.timeout(11000)
  for(const delay of [0,600,1500]){
    if(delay)await wait(delay)
    const info=await request(api+'/applications/'+app+'/activity-instances/'+encodeURIComponent(instance),{
      headers:{Authorization:'Bot '+bot},signal
    })
    if(info.status===401)throw new JoinError('Discord rejected the bot token (401). Update DISCORD_BOT_TOKEN in Cloudflare using this application’s Bot tab.')
    if(info.status===403)throw new JoinError('Discord denied the Activity lookup (403). Check that the bot token belongs to this application.')
    if(info.status===429)throw new JoinError('Discord is rate limiting Activity checks. Wait a moment before retrying.')
    if(info.status===404){
      if(delay===1500)throw new JoinError('Discord could not find this Activity instance (404). Close it and start a new session.')
      continue
    }
    if(!info.ok)throw new JoinError('Discord Activity lookup failed (HTTP '+info.status+'). Try again later.')
    const activity=await info.json()
    if(activity.application_id!==app||activity.instance_id!==instance)throw new JoinError('Discord returned a different Activity instance. Relaunch from Discord.')
    if(Array.isArray(activity.users)&&activity.users.includes(user.id)){
      return {id:user.id,name:user.global_name||user.username,username:user.username,avatar:avatarPath(user)}
    }
  }
  throw new JoinError('Discord found this Activity but has not listed you as a participant. Leave and rejoin the same Activity.')
}
