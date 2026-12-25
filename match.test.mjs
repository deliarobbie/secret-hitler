import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createRoom} from './room.mjs'

function table(n=5,bots=false){
  let room=createRoom()
  const tokens=new Map()
  const update=(token,action='sync',value)=>room.update({token,action,value})
  const host=crypto.randomUUID()
  for(let i=0;i<n;i++){
    if(bots&&i){update(host,'add');continue}
    const token=i?crypto.randomUUID():host
    tokens.set(update(token).me,token)
  }
  update(host,'timer',1)
  const {game:{id}}=update(host,'start')
  for(const token of tokens.values())update(token,'confirm',id)
  const state=()=>room.snapshot().game
  const see=id=>update(tokens.get(id)).game
  const act=(who,choice,turn=state().turn)=>update(tokens.get(who),'move',{id,turn,choice}).game
  const election=(candidate,yes=n)=>{
    const g=state()
    act(g.president,candidate??see(g.president).targets[0])
    g.seats.filter(i=>!g.dead.includes(i)).forEach((i,j)=>act(i,j<yes))
  }
  return {tokens,see,act,state,election,update,host,
    restore(){room=createRoom(structuredClone(room.snapshot()))}}
}
test('secret simultaneous ballots, stale moves, ties, deadlines and chaos',()=>{
  const {state,act,see,election,restore}=table(6)
  const {president:p,seats}=state()
  const other=seats.find(i=>i!==p)
  assert.throws(()=>act(other,p))
  assert.throws(()=>act(p,p))
  act(p,other)
  assert.ok(state().deadline>Date.now())
  const turn=state().turn
  act(p,true)
  restore()
  assert.equal(see(p).myVote,true)
  assert.equal(see(other).myVote,undefined)
  assert.ok(!see(other).votes&&!see(other).ballot)
  assert.throws(()=>act(p,false))
  seats.filter(i=>i!==p).forEach((i,j)=>act(i,j<2))
  assert.equal(state().tracker,1)
  assert.equal(see(p).ballot.votes[p],true)
  assert.throws(()=>act(state().president,p,turn))
  election(null,0)
  const g=state()
  g.drawPile[0]='Fascist'
  g.Fascist=2
  election(null,0)
  assert.equal(g.tracker,0)
  assert.equal(g.Fascist,3)
  assert.equal(g.phase,'nominate')
  assert.equal(g.last,null)
})
test('reconnect and protect hands, term limits and legislative chat',()=>{
  for(const n of [5,6]){
    const {state,act,see,election,restore,update,tokens}=table(n)
    const {president:p,seats}=state()
    const c=seats[(seats.indexOf(p)+2)%n]
    election(c)
    const hand=see(p).hand
    assert.equal(hand.length,3)
    assert.ok(!see(c).hand)
    assert.throws(()=>act(p,3))
    assert.throws(()=>update(tokens.get(c),'chat','secret'))
    restore()
    assert.deepEqual(see(p).hand,hand)
    act(p,1)
    restore()
    assert.deepEqual(see(c).hand,[hand[0],hand[2]])
    assert.ok(!see(p).hand)
    act(c,0)
    const g=state()
    assert.equal(g[hand[0]],1)
    assert.equal(g.discardPile.length,2)
    assert.equal(see(g.president).targets.includes(p),n===5)
    assert.ok(!see(g.president).targets.includes(c))
  }
})
test('investigation shows only party and special election resumes normal order',()=>{
  const {state,act,see,election}=table(9)
  const g=state(),p=g.president
  const target=g.seats.find(i=>i!==p&&g.roles.get(i)!=='Liberal')
  g.drawPile.fill('Fascist')
  election()
  act(p,0);act(g.nominee,0)
  act(p,target)
  assert.deepEqual(see(p).membership,{id:target,party:'Fascist'})
  assert.ok(!see(target).membership)
  act(p,'done')
  election();act(g.president,0);act(g.nominee,0)
  assert.ok(!see(g.president).targets.includes(target))
  act(g.president,see(g.president).targets[0]);act(g.president,'done')
  const caller=g.president
  election();act(caller,0);act(g.nominee,0)
  act(caller,p)
  assert.equal(g.president,p)
  election(null,0)
  assert.equal(g.president,g.seats[(g.seats.indexOf(caller)+1)%9])
})
test('peek keeps deck order and execution restricts participation',()=>{
  const {state,act,see,election,tokens,update}=table()
  const g=state()
  g.Fascist=2
  g.drawPile.fill('Fascist')
  election();act(g.president,0);act(g.nominee,0)
  const top=g.drawPile.slice(0,3)
  assert.deepEqual(see(g.president).peek,top)
  assert.ok(!see(g.nominee).peek)
  act(g.president,'done')
  assert.deepEqual(g.drawPile.slice(0,3),top)
  election(see(g.president).targets.find(i=>g.roles.get(i)!=='Hitler'))
  act(g.president,0);act(g.nominee,0)
  const target=see(g.president).targets.find(i=>g.roles.get(i)!=='Hitler')
  act(g.president,target)
  assert.throws(()=>update(tokens.get(target),'chat','hello'))
  assert.ok(!see(g.president).targets.includes(target))
  act(g.president,see(g.president).targets[0])
  assert.throws(()=>act(target,true))
})
test('veto accepted, veto denied, chaos and reshuffle',()=>{
  for(const count of [0,1,2]){
    const {state,act,see,election}=table()
    const g=state()
    g.Fascist=5
    g.tracker=count
    g.drawPile=['Liberal','Liberal','Liberal']
    g.discardPile=Array(9).fill('Fascist')
    election(see(g.president).targets.find(i=>g.roles.get(i)!=='Hitler'))
    act(g.president,0)
    act(g.nominee,'veto')
    act(g.president,count!==1)
    if(count===1){
      assert.throws(()=>act(g.nominee,'veto'))
      act(g.nominee,0)
    }
    assert.equal(g.tracker,count===0?1:0)
    assert.equal(g.drawPile.length,count===0?12:11)
    assert.equal(g.discardPile.length,0)
  }
})
test('all victory conditions reveal roles and lock the match',()=>{
  for(const mode of ['Liberal','Fascist','elected','executed']){
    const {state,act,see,election}=table()
    const g=state()
    const h=g.seats.find(i=>g.roles.get(i)==='Hitler')
    if(g.president===h)g.president=g.seats.find(i=>i!==h)
    g.Fascist=mode==='Fascist'?5:3
    g.Liberal=4
    g.drawPile.fill(mode==='Liberal'?'Liberal':'Fascist')
    election(mode==='elected'?h:see(g.president).targets.find(i=>i!==h))
    if(mode!=='elected'){act(g.president,0);act(g.nominee,0)}
    if(mode==='executed')act(g.president,h)
    assert.equal(g.result.winner,['Liberal','executed'].includes(mode)?'Liberal':'Fascist')
    assert.equal(see(h).roles[h],'Hitler')
    assert.throws(()=>act(h,true))
  }
})
test('one human can complete matches with bots at every table size and restart',()=>{
  for(let n=5;n<=10;n++){
    const {state,act,see,tokens,host,update}=table(n,true)
    const id=[...tokens.keys()][0],g=state()
    for(let i=0;i<300&&!g.result;i++){
      g.botAt=0
      const v=see(id)
      if(v.active)act(id,v.targets?.[0]??(['vote','veto'].includes(v.phase)?true:v.hand?0:'done'))
      const deck=[...g.drawPile,...g.hand,...g.discardPile]
      assert.equal(deck.filter(p=>p==='Liberal').length+g.Liberal,6)
      assert.equal(deck.filter(p=>p==='Fascist').length+g.Fascist,11)
    }
    assert.ok(g.result)
    assert.equal(update(host,'reset',g.id).game,null)
    assert.notEqual(update(host,'start').game.id,g.id)
  }
})
