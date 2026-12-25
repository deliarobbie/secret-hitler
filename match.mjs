import {randomInt} from 'node:crypto'

export function shuffle(items){
  for(let i=items.length-1;i>0;i--){
    const j=randomInt(i+1)
    ;[items[i],items[j]]=[items[j],items[i]]
  }
  return items
}
const pick=items=>items[randomInt(items.length)]
const party=role=>role==='Liberal'?'Liberal':'Fascist'
const living=g=>g.seats.filter(id=>!g.dead.includes(id))
const next=(g,id)=>{
  let index=g.seats.indexOf(id)
  do{index=(index+1)%g.seats.length}while(g.dead.includes(g.seats[index]))
  return g.seats[index]
}
function phase(g,key){
  g.phase=key
  g.turn++
  g.botAt=Date.now()+1100
  g.deadline=null
}
export function begin(g){
  Object.assign(g,{turn:0,dead:[],investigated:[],tracker:0,Liberal:0,Fascist:0,
    history:[],votes:new Map(),hand:[],president:pick(g.seats),round:1})
  phase(g,'nominate')
}
function advance(g){
  g.president=next(g,g.resume??g.president)
  g.resume=null
  g.nominee=null
  g.round++
  phase(g,'nominate')
}
function win(g,winner,reason){
  g.result={winner,reason}
  g.history.push(winner+' victory. '+reason)
  phase(g,'finished')
}
function refill(g){
  if(g.drawPile.length<3){
    g.drawPile=shuffle(g.drawPile.concat(g.discardPile))
    g.discardPile=[]
    g.history.push('Policy deck reshuffled.')
  }
}
function enact(g,policy,chaos=false){
  g.tracker=0
  g[policy]++
  g.history.push((chaos?'Chaos! Top policy enacted':'Policy enacted')+' · '+policy+' #'+g[policy])
  if(g.Liberal===5)return win(g,'Liberal','Five Liberal policies enacted.')
  if(g.Fascist===6)return win(g,'Fascist','Six Fascist policies enacted.')
  refill(g)
  const power=!chaos&&policy==='Fascist'&&g.powers[g.Fascist-1]
  if(!power)return advance(g)
  if(power==='Policy peek')return phase(g,'peek')
  if(power==='Investigate')return phase(g,'investigate')
  if(power==='Special election')return phase(g,'special')
  phase(g,'execute')
}
function failGovernment(g){
  if(++g.tracker<3)return advance(g)
  g.last=null
  enact(g,g.drawPile.shift(),true)
}
function targets(g){
  const alive=living(g)
  return alive.filter(id=>{
    if(id===g.president)return false
    if(g.phase==='nominate')return id!==g.last?.chancellor&&(alive.length<=5||id!==g.last?.president)
    if(g.phase==='investigate')return !g.investigated.includes(id)
    return true
  })
}
function actor(g,id){
  if(g.phase==='finished'||g.dead.includes(id))return false
  if(g.phase==='vote')return !g.votes.has(id)
  return id===(g.phase==='enact'?g.nominee:g.president)
}
export function muted(g,id){
  return !g.result&&(g.dead.includes(id)||(['discard','enact','veto'].includes(g.phase)&&[g.president,g.nominee].includes(id)))
}
export function view(g,id){
  const {phase,turn,round,president,nominee,tracker,dead,history,result,deadline,Liberal,Fascist}=g
  const active=actor(g,id)
  const data={phase,turn,round,president,nominee,tracker,dead,history,result,deadline,Liberal,Fascist,
    active,muted:muted(g,id),serverTime:Date.now(),ballot:g.ballot}
  if(result)data.roles=Object.fromEntries(g.roles)
  if(phase==='vote'){
    data.voted=g.votes.size
    data.myVote=g.votes.get(id)
  }
  if(active){
    if(['nominate','special','investigate','execute'].includes(phase))data.targets=targets(g)
    if(['discard','enact'].includes(phase))data.hand=g.hand
    if(phase==='enact')data.canVeto=Fascist>=5&&!g.refused
    if(phase==='peek')data.peek=g.drawPile.slice(0,3)
    if(phase==='membership')data.membership={id:g.subject,party:party(g.roles.get(g.subject))}
  }
  return data
}
function vote(g,id,choice,name){
  g.votes.set(id,choice)
  const alive=living(g)
  if(g.votes.size<alive.length)return
  const yes=alive.filter(i=>g.votes.get(i)).length
  const passed=yes>alive.length/2
  g.ballot={round:g.round,votes:Object.fromEntries(g.votes),passed,yes,total:alive.length}
  g.history.push((passed?'Elected':'Rejected')+' · '+yes+'/'+alive.length+' Ja · '+
    alive.map(i=>name(i)+' '+(g.votes.get(i)?'Ja':'Nein')).join(', '))
  g.votes.clear()
  if(!passed)return failGovernment(g)
  g.last={president:g.president,chancellor:g.nominee}
  if(g.Fascist>=3&&g.roles.get(g.nominee)==='Hitler')return win(g,'Fascist',name(g.nominee)+' was elected Chancellor as Hitler after at least three Fascist policies.')
  g.hand=g.drawPile.splice(0,3)
  g.refused=false
  phase(g,'discard')
}

// The turn is shared by concurrent voters and changes at every phase boundary.
export function move(g,id,input,name,timer){
  if(input?.id!==g.id||input.turn!==g.turn)throw Error('That turn has ended.')
  if(!actor(g,id))throw Error('You cannot act now.')
  const c=input.choice
  const invalid=()=>{throw Error('Invalid choice.')}
  if(['nominate','special','investigate','execute'].includes(g.phase)&&!targets(g).includes(c))invalid()
  switch(g.phase){
    case 'nominate':
      g.nominee=c
      g.history.push('Round '+g.round+' · '+name(id)+' nominated '+name(c)+'.')
      phase(g,'vote')
      if(timer)g.deadline=Date.now()+timer*60000
      return
    case 'vote':
      if(typeof c!=='boolean')invalid()
      return vote(g,id,c,name)
    case 'discard':
    case 'enact':
      if(c==='veto'&&g.phase==='enact'&&g.Fascist>=5&&!g.refused){
        g.history.push('Chancellor requested a veto.')
        return phase(g,'veto')
      }
      if(!Number.isInteger(c)||c<0||c>=g.hand.length)invalid()
      if(g.phase==='discard'){
        g.discardPile.push(...g.hand.splice(c,1))
        return phase(g,'enact')
      }
      const policy=g.hand[c]
      g.discardPile.push(g.hand[1-c])
      g.hand=[]
      return enact(g,policy)
    case 'veto':
      if(typeof c!=='boolean')invalid()
      if(!c){
        g.refused=true
        g.history.push('Veto refused. Chancellor must enact a policy.')
        return phase(g,'enact')
      }
      g.history.push('Veto approved. Both policies discarded.')
      g.discardPile.push(...g.hand.splice(0))
      refill(g)
      return failGovernment(g)
    case 'investigate':
      g.subject=c
      g.investigated.push(c)
      g.history.push(name(id)+' investigated '+name(c)+'.')
      return phase(g,'membership')
    case 'membership':
    case 'peek':
      if(c!=='done')invalid()
      if(g.phase==='peek')g.history.push(name(id)+' viewed the next three policies.')
      return advance(g)
    case 'special':
      g.history.push(name(id)+' called a special election for '+name(c)+'.')
      g.resume=id
      g.president=c
      g.nominee=null
      g.round++
      return phase(g,'nominate')
    case 'execute':
      g.dead.push(c)
      g.history.push(name(id)+' executed '+name(c)+'.')
      if(g.roles.get(c)==='Hitler')return win(g,'Liberal','Hitler was executed.')
      return advance(g)
    default:invalid()
  }
}

// Decisions receive the same filtered information as a human seat.
function botChoice(v,id,role,known){
  const side=party(role)
  if(v.targets){
    const allies=v.targets.filter(i=>known[i])
    const others=v.targets.filter(i=>!known[i])
    if(['execute','investigate'].includes(v.phase)&&others.length)return pick(others)
    if(v.Fascist>=3&&v.phase==='nominate'&&allies.length)return allies.find(i=>known[i]==='Hitler')??pick(allies)
    return pick(v.targets)
  }
  if(v.phase==='vote')return id===v.president||id===v.nominee||!!known[v.nominee]||randomInt(10)<7
  if(v.phase==='discard'){
    const index=v.hand.findIndex(p=>p!==side)
    return index<0?0:index
  }
  if(v.phase==='enact'){
    if(v.hand.includes(side))return v.hand.indexOf(side)
    return v.canVeto?'veto':0
  }
  if(v.phase==='veto')return side==='Liberal'
  return 'done'
}
export function tick(g,people,name,timer,allies){
  if(!g?.phase||g.result||Date.now()<g.botAt)return false
  const bots=people.filter(p=>p.bot&&actor(g,p.id))
  for(const {id} of bots){
    const choice=botChoice(view(g,id),id,g.roles.get(id),allies(id))
    move(g,id,{id:g.id,turn:g.turn,choice},name,timer)
  }
  return bots.length>0
}
