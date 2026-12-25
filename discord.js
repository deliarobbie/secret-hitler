import {DiscordSDK, Events, Common} from '@discord/embedded-app-sdk'

const status=document.getElementById('status')
const notice=document.getElementById('notice')
const table=document.querySelector('.board')
table.inert=true
async function post(path,body){
  const res=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)})
  const data=await res.json()
  if(!res.ok)throw Error(data.error||'Activity request failed.')
  return data
}
async function launch(){
  status.textContent='Connecting to Discord'
  const {client_id,ready,testPlayers}=await (await fetch('/api/config')).json()
  if(!ready)throw Error('Set the Discord application ID and both Cloudflare secrets first.')
  if(!new URLSearchParams(location.search).has('frame_id'))throw Error('Launch this app from the Discord App Launcher.')
  const sdk=new DiscordSDK(client_id)
  await Promise.race([sdk.ready(),new Promise((_,reject)=>setTimeout(()=>reject(Error('Discord did not respond. Check the URL mapping.')),15000))])
  const {code}=await sdk.commands.authorize({client_id,response_type:'code',state:crypto.randomUUID(),prompt:'none',scope:['identify']})
  const {access_token}=await post('/api/token',{code})
  const auth=await sdk.commands.authenticate({access_token})
  if(!auth?.user||!sdk.instanceId)throw Error('Join an Activity in Discord to play.')
  void sdk.subscribe(Events.ACTIVITY_LAYOUT_MODE_UPDATE,({layout_mode})=>{
    document.documentElement.classList.toggle('pip',layout_mode===Common.LayoutModeTypeObject.PIP)
  }).catch(()=>{ /* Small frames also use the compact CSS layout. */ })
  const instance=sdk.instanceId
  const {token}=await post('/api/join',{instance,access:access_token})
  window.activitySession={token,instance,testPlayers}
  const help=document.querySelectorAll('#guide > p')
  help[0].textContent='Launch together in the same Discord Activity. The first player is the host. Rejoin with the same Discord account to recover your seat.'
  help[1].textContent='The host can deal with 5 to 10 players. Confirm your private cards to enter the board together.'+(testPlayers?' Test players confirm and play automatically.':'')
  help[2].textContent='The room uses Discord display names. Chat and game data expire after inactivity.'
  table.inert=false
  const script=document.createElement('script')
  script.src='/app.js'
  document.head.append(script)
}
launch().catch(error=>{
  status.textContent='Unable to join'
  notice.textContent=error.message||'Could not connect to Discord.'
  const retry=document.createElement('button')
  retry.textContent='Retry'
  retry.onclick=()=>location.reload()
  notice.append(' ',retry)
})
