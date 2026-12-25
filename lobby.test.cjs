const {test}=require('node:test')
const assert=require('node:assert/strict')
const {spawn}=require('node:child_process')
const {once}=require('node:events')
test('local table, permissions, capacity and host transfer',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:4197}})
  t.after(()=>child.kill())
  await once(child.stdout,'data')
  const origin='http://127.0.0.1:4197'
  async function act(token,action='sync',value){
    const response=await fetch(origin+'/room',{method:'POST',headers:{origin,'Content-Type':'application/json'},body:JSON.stringify({token,action,value})})
    return response.json()
  }
  const host=crypto.randomUUID(),guest=crypto.randomUUID()
  const a=await act(host),b=await act(guest)
  assert.equal(a.host,a.me)
  assert.equal(b.host,a.me)
  assert.ok((await act(guest,'add')).error)
  assert.ok((await act(guest,'timer',1)).error)
  assert.ok((await act(guest,'rename','Ada')).error)
  await act(guest,'rename','Sam')
  await act(guest,'chat','Ready')
  assert.equal((await act(host)).messages[0].name,'Sam')
  for(let i=0;i<8;i++)await act(host,'add')
  assert.equal((await act(host)).people.length,10)
  assert.ok((await act(host,'add')).error)
  assert.ok((await act(host,'limit',9)).error)
  assert.ok((await act(crypto.randomUUID())).error)
  await act(host,'leave')
  const room=await act(guest)
  assert.equal(room.host,b.me)
  assert.equal((await act(guest,'remove',room.people[1].id)).people.length,8)
  await act(guest,'leave')
  assert.equal((await act(host)).people.length,1)
})

test('private deals, confirmation barrier and boards for every table size',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:4196}})
  t.after(()=>child.kill())
  await once(child.stdout,'data')
  const origin='http://127.0.0.1:4196'
  const tokens=Array.from({length:10},()=>crypto.randomUUID())
  const act=async(i,action='sync',value)=>(await fetch(origin+'/room',{
    method:'POST',headers:{origin,'Content-Type':'application/json'},
    body:JSON.stringify({token:tokens[i],action,value})
  })).json()
  for(let i=0;i<4;i++)await act(i)
  assert.ok((await act(0,'start')).error)
  for(let n=5;n<=10;n++){
    const seats=Array.from({length:n},(_,i)=>i)
    await act(n-1)
    assert.ok((await act(1,'start')).error)
    const {game:{id}}=await act(0,'start')
    assert.ok((await act(1,'reset',id)).error)
    assert.ok((await act(0,'add')).error)
    assert.ok((await act(0,'start')).error)
    assert.ok((await act(0,'confirm','stale')).error)
    for(const i of seats.slice(0,-1)){
      const {game}=await act(i,'confirm',id)
      assert.equal(game.ready,i+1)
      assert.equal(game.board,false)
      assert.equal(game.known,undefined)
    }
    assert.equal((await act(0,'confirm',id)).game.ready,n-1)
    assert.equal((await act(n-1,'confirm',id)).game.board,true)
    const views=await Promise.all(seats.map(i=>act(i)))
    assert.equal(new Set(views.map(v=>v.game.card)).size,n)
    for(const [i,{game,people}] of views.entries()){
      assert.ok(game.card.startsWith('images/roles/role-'+game.role.toLowerCase()))
      assert.equal((await act(i)).game.card,game.card)
      assert.ok(people.every(p=>!('card' in p)))
      const image=await fetch(origin+'/'+game.card)
      assert.equal(image.headers.get('content-type'),'image/png')
      if(game.role==='Liberal'){
        const bytes=Buffer.from(await image.arrayBuffer())
        assert.equal(bytes.readUInt32BE(16),500)
        assert.equal(bytes.readUInt32BE(20),712)
      }
    }
    const roles=Object.fromEntries(views.map(v=>[v.me,v.game.role]))
    assert.equal(views.filter(v=>v.game.role==='Hitler').length,1)
    assert.equal(views.filter(v=>v.game.role==='Fascist').length,[1,1,2,2,3,3][n-5])
    assert.equal(views.filter(v=>v.game.role==='Liberal').length,[3,4,4,5,5,6][n-5])
    for(const {me,game,people} of views){
      assert.equal(game.drawCount,17)
      assert.equal(game.discardCount,0)
      assert.ok(!('drawPile' in game)&&!('discardPile' in game))
      assert.deepEqual(game.seats,views[0].game.seats)
      assert.deepEqual([...game.seats].sort(),Object.keys(roles).sort())
      assert.deepEqual(game.powers,[n>=9?'Investigate':null,n>=7?'Investigate':null,n>=7?'Special election':'Policy peek','Execution','Execution + veto','Victory'])
      assert.ok(people.every(p=>!('role' in p)&&!('token' in p)))
      const expected={}
      if(game.role==='Fascist'||(game.role==='Hitler'&&n<7)){
        for(const [other,role] of Object.entries(roles))if(other!==me&&role!=='Liberal')expected[other]=role
      }
      assert.deepEqual(game.known,expected)
    }
    assert.equal((await act(0,'reset',id)).game,null)
  }
})

test('all organized game images are served from their public paths',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:4195}})
  t.after(()=>child.kill())
  await once(child.stdout,'data')
  const {readdir}=require('node:fs/promises')
  const paths=await readdir('public/images',{recursive:true})
  const images=paths.filter(path=>/\.(png|svg)$/.test(path))
  assert.ok(images.length>=25)
  for(const image of images){
    const path=image.replaceAll('\\','/')
    const response=await fetch('http://127.0.0.1:4195/images/'+path)
    assert.equal(response.status,200,path)
    assert.match(response.headers.get('content-type'),/^image\//)
    assert.ok((await response.arrayBuffer()).byteLength>0)
  }
})

test('legal pages work without authentication or the Discord SDK',async t=>{
  const child=spawn(process.execPath,['server.mjs'],{env:{...process.env,PORT:4194}})
  t.after(()=>child.kill())
  await once(child.stdout,'data')
  const base='http://127.0.0.1:4194'
  for(const [path,title] of [['/privacy','Privacy Policy'],['/tos','Terms of Service']]){
    const response=await fetch(base+path)
    assert.equal(response.status,200)
    assert.match(response.headers.get('content-type'),/^text\/html/)
    const html=await response.text()
    assert.ok(html.includes('<h1>'+title+'</h1>'))
    assert.doesNotMatch(html,/<script/)
    assert.ok(html.includes('href="/privacy"')&&html.includes('href="/tos"'))
    assert.equal((await fetch(base+path,{method:'HEAD'})).status,200)
  }
  assert.equal((await fetch(base+'/legal.css')).status,200)
})
