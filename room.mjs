import {shuffle,begin,move,view,tick,muted} from './match.mjs'
import {randomUUID} from 'node:crypto'
const art={
  Liberal:Array.from({length:6},(_,i)=>'role-liberal-'+(i+1)+'.png'),
  Fascist:Array.from({length:3},(_,i)=>'role-fascist-'+(i+1)+'.png'),
  Hitler:['role-hitler.png']
}
const names=['Ada','Otto','Clara','Max','Fritz','Emma','Hans','Lena','Karl','Vera']
export function createRoom(saved){
let {people=[], messages=[], settings={limit:10,timer:0,order:'Random'},game=null}=saved??{}

function deal(){
  const n=people.length
  if(n<5||n>10) throw Error('You need 5–10 players.')
  const count=Math.floor((n-3)/2)
  const roles=shuffle(['Hitler',...Array(count).fill('Fascist'),...Array(n-count-1).fill('Liberal')])
  const seats=people.map(p=>p.id)
  if(settings.order==='Random')shuffle(seats)
  const decks={Liberal:shuffle([...art.Liberal]),Fascist:shuffle([...art.Fascist]),Hitler:[...art.Hitler]}
  game={id:randomUUID(),seats,roles:new Map(seats.map((id,i)=>[id,roles[i]])),
    drawPile:shuffle([...Array(6).fill('Liberal'),...Array(11).fill('Fascist')]),
    discardPile:[],
    cards:new Map(seats.map((id,i)=>[id,'images/roles/'+decks[roles[i]].pop()])),
    ready:new Set(people.filter(p=>p.bot).map(p=>p.id)),
    powers:[n>=9?'Investigate':null,n>=7?'Investigate':null,n>=7?'Special election':'Policy peek','Execution','Execution + veto','Victory']}
  messages=[]
}
function allies(id){
  const role=game.roles.get(id)
  if(role!=='Fascist'&&!(role==='Hitler'&&game.seats.length<=6))return {}
  return Object.fromEntries([...game.roles].filter(([key,r])=>key!==id&&r!=='Liberal'))
}
function name(id){return people.find(p=>p.id===id).name}
function privateView(me){
  if(!game)return null
  const {id,seats,roles,ready,powers}=game
  const role=roles.get(me.id)
  const board=ready.size===seats.length
  return {id,role,card:game.cards.get(me.id),confirmed:ready.has(me.id),ready:ready.size,board,
    ...(board?{seats,powers,drawCount:game.drawPile.length,discardCount:game.discardPile.length,
      known:allies(me.id),...view(game,me.id)}:{})}
}
function prune(){
  // Keep the original seats and deal intact through reloads and background tabs.
  if(game && people.some(p=>!p.bot && Date.now()-p.last<90000))return
  game=null
  people=people.filter(p=>p.bot || Date.now()-p.last<20000)
  if(!people.some(p=>!p.bot)){
    people=[]
    messages=[]
    settings={limit:10,timer:0,order:'Random'}
  }
}
function add(token,identity){
  if(game)throw Error('A game is in progress. Waiting for the next lobby.')
  if(people.length>=settings.limit) throw Error('The lobby is full.')
  const fallback=names.find(n=>!people.some(p=>p.name.toLowerCase()===n.toLowerCase()))
  let name=identity?.name||fallback
  if(people.some(p=>p.name===name))name=identity?.username||fallback
  if(people.some(p=>p.name===name))name=fallback
  const player={id:randomUUID(),name,token,bot:!token,last:Date.now(),face:people.length%4}
  people.push(player)
  return player
}
function update({token,action,value},identity){
  prune()
  if(typeof token!=='string'|| !/^[a-f0-9-]{36}$/.test(token)) throw Error('Invalid session.')
  let me=people.find(p=>p.token===token)
  if(!me && action==='sync') me=add(token,identity)
  if(!me) throw Error('Session expired.')
  // Only a verified Discord join can set or refresh the profile picture.
  if(identity)me.avatar=identity.avatar
  me.last=Date.now()
  const host=people.find(p=>!p.bot&&Date.now()-p.last<90000)
  if(action==='leave'&&game){
    me.last=0
    return {}
  }else if(action==='reset'&&game&&me===host&&value===game.id){
    game=null
    messages=[]
    prune()
  }else if(action==='confirm'&&game&&value===game.id){
    game.ready.add(me.id)
  }else if(action==='move'&&game?.phase){
    move(game,me.id,value,name,settings.timer)
  }else if(game&&action!=='sync'&&!(action==='chat'&&game.ready.size===people.length)){
    throw Error('The deal is locked.')
  }else if(action==='chat'){
    if(game&&muted(game,me.id))throw Error('Chat is paused for you.')
    if(typeof value!=='string'||!value.trim()||value.length>220) throw Error('Invalid message.')
    messages.push({name:me.name,text:value.trim(),time:Date.now(),id:me.id})
    messages=messages.slice(-60)
  }else if(action==='rename'){
    if(typeof value!=='string'|| !value.trim()||value.length>18) throw Error('Enter a name up to 18 characters.')
    if(people.some(p=>p!==me && p.name.toLowerCase()===value.trim().toLowerCase())) throw Error('Name already taken.')
    me.name=value.trim()
  }else if(action==='leave'){
    people=people.filter(p=>p!==me)
    prune()
    return {}
  }else if(action!=='sync'){
    if(host!==me) throw Error('Only the host can do that.')
    if(action==='start') deal()
    else if(action==='add') add(null)
    else if(action==='remove') people=people.filter(p=>!p.bot||p.id!==value)
    else if(action==='limit' && Number.isInteger(value)&&value>=5&&value<=10&&value>=people.length) settings.limit=value
    else if(action==='timer' && [0,1,2,3].includes(value)) settings.timer=value
    else if(action==='order' && ['Random','Join order'].includes(value)) settings.order=value
    else throw Error('Invalid setting.')
  }
  if(game&&game.ready.size===people.length){
    if(!game.phase)begin(game)
    if(action==='sync')tick(game,people,name,settings.timer,allies)
  }
  return {me:me.id,host:host.id,settings,messages,game:privateView(me),people:people.map(({id,name,bot,face,avatar})=>({id,name,bot,face,avatar}))}
}
return {update,snapshot:()=>({people,messages,settings,game})}
}

