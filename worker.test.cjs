const {test}=require('node:test')
const assert=require('node:assert/strict')
const {Miniflare,Response,convertV4MiniflareOptions}=require('miniflare')

test('Worker authenticates participants, isolates tables and preserves private deals',async t=>{
  const app='123456789012345678'
  let avatar='a_'+'a'.repeat(32)
  const mf=new Miniflare(convertV4MiniflareOptions({
    compatibilityDate:'2026-06-01',compatibilityFlags:['nodejs_compat'],
    modules:['worker.mjs','room.mjs','match.mjs','identity.mjs'].map(path=>({type:'ESModule',path})),
    durableObjects:{ROOMS:{className:'ActivityRoom',useSQLite:true}},
    bindings:{DISCORD_CLIENT_ID:app,DISCORD_CLIENT_SECRET:'fake',DISCORD_BOT_TOKEN:'mock'},
    outboundService:async req=>{
      const url=new URL(req.url)
      const auth=req.headers.get('authorization')
      if(url.hostname==='cdn.discordapp.com'){
        if(auth||url.search!=='?size=128')return new Response(null,{status:400})
        return new Response('mock',{headers:{'Content-Type':'image/png'}})
      }
      if(url.pathname.endsWith('/oauth2/token'))return Response.json({access_token:'1',refresh_token:'hidden'})
      if(url.pathname.endsWith('/oauth2/@me')){
        const id=auth.slice(7)
        return Response.json({application:{id:id==='foreign'?'other':app},user:{id,username:'user'+id,avatar:id==='1'?avatar:null,discriminator:id==='3'?'1234':'0'}})
      }
      if(auth!=='Bot mock')return new Response(null,{status:401})
      return Response.json({application_id:app,instance_id:url.pathname.split('/').pop(),users:['1','2','3','4','5']})
    }
  }))
  t.after(()=>mf.dispose())
  const post=async(path,body)=> (await mf.dispatchFetch('https://example.org/'+path,{
    method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
  })).json()
  const join=(access,instance='a')=>post('api/join',{access,instance})
  const act=(token,action='sync',value,instance='a')=>post('room',{instance,token,action,value})
  assert.deepEqual(await post('api/token',{code:'stub'}),{access_token:'1'})
  assert.ok((await join('foreign')).error)
  assert.ok((await join('stranger')).error)
  const seats=[]
  for(const id of ['1','2','3','4','5']){
    const data=await join(id)
    assert.ok(data.token,data.error)
    seats.push(data.token)
  }
  const host=seats[0]
  const roster=(await act(host)).people
  assert.equal(roster[0].avatar,'/api/avatar/avatars/1/'+avatar+'.png')
  assert.equal(roster[1].avatar,'/api/avatar/embed/avatars/0.png')
  assert.equal(roster[2].avatar,'/api/avatar/embed/avatars/4.png')
  for(const player of roster){
    const image=await mf.dispatchFetch('https://example.org'+player.avatar)
    assert.equal(image.headers.get('content-type'),'image/png')
  }
  assert.equal((await mf.dispatchFetch('https://example.org/api/avatar/other.png')).status,404)
  const other=await join('1','b')
  assert.equal((await act(other.token,'sync',null,'b')).people.length,1)
  assert.ok((await act(host,'sync',null,'b')).expired)
  assert.ok((await act(host,'add')).error)
  assert.ok((await act(host,'rename','Spoof')).error)
  const started=await act(host,'start')
  assert.equal(started.people[0].name,'user1')
  assert.equal(started.people[0].avatar,roster[0].avatar)
  for(const seat of seats)await act(seat,'confirm',started.game.id)
  avatar='b'.repeat(32)
  const restored=await act((await join('1')).token)
  assert.equal(restored.people[0].avatar,'/api/avatar/avatars/1/'+avatar+'.png')
  assert.equal(restored.me,started.me)
  assert.equal(restored.game.card,started.game.card)
  assert.ok(restored.game.board)
  assert.ok((await act(host)).expired)
  seats[0]=(await join('1')).token
  // Play to a verdict through authenticated requests, including private hands.
  let state=await act(seats[0])
  for(let step=0;step<180&&!state.game.result;step++){
    const views=await Promise.all(seats.map(token=>act(token)))
    const i=views.findIndex(s=>s.game.active)
    assert.ok(i>=0)
    const g=views[i].game
    for(const {game} of views){
      if(!game.active)assert.ok(!game.hand&&!game.peek&&!game.membership)
      assert.ok(!game.roles&&!game.votes)
    }
    const choice=g.targets?.[0]??(g.phase==='vote'?true:g.hand?0:'done')
    state=await act(seats[i],'move',{id:g.id,turn:g.turn,choice})
    assert.ok(state.game,state.error)
  }
  assert.ok(state.game.result)
  assert.equal(Object.keys(state.game.roles).length,5)
  assert.equal((await act(seats[0],'reset',state.game.id)).game,null)
})



test('Discord join retries missing instance and delayed membership, never accepts a rejected token',async()=>{
  const {identify,JoinError}=await import('./identity.mjs')
  const env={DISCORD_CLIENT_ID:'123',DISCORD_BOT_TOKEN:'  Bot mock  '}
  const delays=[]
  let lookups=0
  const profile={application:{id:'123'},user:{id:'1',username:'Sam'}}
  const request=async(url,options)=>{
    if(url.endsWith('/oauth2/@me'))return Response.json(profile)
    assert.equal(options.headers.Authorization,'Bot mock')
    lookups++
    if(lookups===1)return new Response(null,{status:404})
    return Response.json({application_id:'123',instance_id:'table',users:lookups===2?[]:['1']})
  }
  const result=await identify('table','test',env,request,async ms=>delays.push(ms))
  assert.equal(result.id,'1')
  assert.equal(delays.length,2)
  for(const status of [401,403,429]){
    const reject=async url=>url.endsWith('/oauth2/@me')?Response.json(profile):new Response(null,{status})
    await assert.rejects(identify('table','test',env,reject,()=>assert.fail('Unexpected retry')),e=>e instanceof JoinError&&!e.message.includes('mock'))
  }
})
