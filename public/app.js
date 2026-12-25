const $=id=>document.getElementById(id)
const icons={
 book:'M2 4Q7 2 12 6Q17 2 22 4V20Q17 18 12 21Q7 18 2 20ZM12 6V21',
 users:'M15 21V19Q15 14 8 14T1 19V21M8 11A4 4 0 1 1 8.01 11M16 4Q22 7 16 11M18 15Q23 16 23 21',
 settings:'M2 6H6M10 6H22M2 18H14M18 18H22M8 9A3 3 0 1 1 8.01 9M16 21A3 3 0 1 1 16.01 21',
 chat:'M2 3H22V17H10L4 22V17H2ZM7 8H17M7 12H14',
 send:'M2 10L22 2L14 22L11 13ZM11 13L22 2',
 arrow:'M2 12H22M14 4L22 12L14 20',
 hour:'M4 2H20M4 22H20M6 2V7L17 17V22M18 2V7L7 17V22M7 6H17M9 19H15',
 pencil:'M3 21L4 16L17 3L21 7L8 20ZM14 6L18 10',
 crown:'M2 6L7 11L12 4L17 11L22 6L19 18H5ZM6 21H18',
 mail:'M1 5H23V20H1ZM1 5L12 14L23 5M1 20L9 12M23 20L15 12',
 person:'M20 22V19Q20 14 12 14T4 19V22M12 11A4.5 4.5 0 1 1 12.01 11'
}
function icon(key){return '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[key]+'"/></svg>'}
document.querySelectorAll('i').forEach(i=>i.innerHTML=icon(i.dataset.icon))
const reload=performance.getEntriesByType('navigation')[0]?.type==='reload'
const activity=window.activitySession
const token=activity?.token||(reload&&sessionStorage.seat)||crypto.randomUUID()
if(!activity)sessionStorage.seat=token
let expired=false
let room, previous='', chatKey='', pending=Promise.resolve()
function send(action='sync',value){
  pending=pending.then(async()=>{
    try{
      const response=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,instance:activity?.instance,action,value}),signal:AbortSignal.timeout(activity?12000:4000)})
      const data=await response.json()
      if(activity&&response.status===401){
        expired=true
        offline('Session expired')
        displayDeal(null,false)
        $('list').replaceChildren()
        $('log').replaceChildren()
        $('notice').textContent=data.error
        return false
      }
      if(data.error){
        if(action==='rename') $('problem').textContent=data.error
        else $('notice').textContent=data.error
        if(action==='sync') offline('Waiting for a seat')
        return false
      }
      if(action!=='sync'||!room) $('notice').textContent=''
      room=data
      render()
      return true
    }catch{offline('Reconnecting…');return false}
  })
  return pending
}
function offline(label){
  closeDecision()
  actionKey=''
  $('compactPhase').textContent=label
  $('compactCount').textContent=''
  room=null
  previous=''
  $('status').textContent=label
  $('status').className=''
  $('options').disabled=$('start').disabled=$('add').disabled=$('message').disabled=true
}
function el(tag,text,cls){
  const node=document.createElement(tag)
  node.textContent=text
  if(cls)node.className=cls
  return node
}
function button(label,html,fn){
  const b=el('button','')
  b.setAttribute('aria-label',label)
  b.innerHTML=html
  b.onclick=fn
  return b
}
let lastSeen=''
function updateChat(messages){
  const latest=messages.at(-1)
  const key=m=>JSON.stringify(m)
  if(!room.game||$('chatTab').getAttribute('aria-expanded')==='true')lastSeen=key(latest)
  const start=messages.findLastIndex(m=>key(m)===lastSeen)+1
  const count=messages.slice(start).filter(m=>m.id!==room.me).length
  $('unread').textContent=count||''
}
function setChat(expanded,focus=true){
  $('historyTab').setAttribute('aria-expanded',!expanded)
  $('chatTab').setAttribute('aria-expanded',expanded)
  $('events').hidden=expanded
  if(!expanded||!room)return
  updateChat(room.messages)
  $('log').scrollTop=$('log').scrollHeight
  if(focus)$('message').focus({preventScroll:true})
}
$('historyTab').onclick=()=>setChat(false)
$('chatTab').onclick=()=>setChat(true)
$('chatPanel').onkeydown=e=>{
  if(e.key==='Escape'&&room?.game){
    setChat(false)
    $('chatTab').focus()
  }
}
function avatarFor(p){
  const avatar=el('span','','avatar a'+p.face)
  avatar.innerHTML='<span></span>'
  if(p.avatar){
    const photo=new Image()
    photo.alt=''
    photo.onerror=()=>photo.remove()
    photo.src=p.avatar
    avatar.append(photo)
  }
  return avatar
}
function render(){
  const {me,host,people,settings,messages}=room
  const own=me===host,n=people.length
  $('compactPhase').textContent=room.game?(room.game.board?'At the table':'Role reveal'):'Lobby'
  $('compactCount').textContent=room.game&&!room.game.board
    ?room.game.ready+'/'+n+' confirmed'
    :n+(n===1?' player':' players')
  $('status').className='online'
  $('status').textContent=room.game?.board&&!review?'Connected':activity?'Discord Activity':'Local session'
  $('message').disabled=false
  const game=room.game
  displayDeal(game,own)
  const key=JSON.stringify([me,host,people,settings,game?.id,game?.board,game?.turn])
  if(previous!==key){
    previous=key
    $('count').textContent=game?n+' seats':n+' / '+settings.limit
    const list=$('list')
    list.replaceChildren()
    const reveal=game?.ballot&&game.ballot.round!==revealedRound
    if(reveal)revealedRound=game.ballot.round
    const roster=game?.board?game.seats.map(id=>people.find(p=>p.id===id)):people
    for(const p of roster){
      const row=el('div','','row')
      const avatar=avatarFor(p)
      row.append(avatar,el('b',p.name))
      if(game){
        row.title=p.name
        const role=game.roles?.[p.id]??(p.id===me?game.role:game.known?.[p.id])
        if(game.board)decorateSeat(row,game,p.id,reveal,role)
        list.append(row)
        continue
      }
      if(p.id===me){
        row.append(el('small','You'))
        if(!activity)row.append(button('Edit name',icon('pencil'),()=>{
          $('username').value=p.name
          $('problem').textContent=''
          $('profile').showModal()
          $('username').select()
        }))
      }
      if(p.id===host){
        const badge=el('span','','badge')
        badge.innerHTML=icon('crown')+' Host'
        row.append(badge)
      }
      if(p.bot){
        row.append(el('small','Test'))
        if(own)row.append(button('Remove '+p.name,'×',()=>send('remove',p.id)))
      }
      list.append(row)
    }
    for(let i=n;i<5;i++){
      const row=el('div','','row empty')
      row.innerHTML='<span>'+icon('person')+'</span> Waiting for player…'
      list.append(row)
    }
    $('add').hidden=!own||!!game||!!(activity&&!activity.testPlayers)
    $('add').disabled=n>=settings.limit
    $('options').disabled=!own
    $('less').disabled=settings.limit<=Math.max(5,n)
    $('more').disabled=settings.limit>=10
    $('limit').textContent=settings.limit
    $('access').textContent=own?'Only you can edit settings':'Only the host can edit settings'
    for(const id of ['timer','order']){
      for(const b of $(id).children)b.setAttribute('aria-pressed',String(settings[id])===b.value)
    }
    $('waiting').textContent=n<5?'Waiting for players':own?'Ready to start':'Waiting for host'
    $('needed').textContent=n<5?'Need '+(5-n)+' more player'+(n===4?'':'s')+' to start.':'All required seats are filled.'
    $('start').disabled=!own||n<5

  }
  const next=JSON.stringify(messages)
  if(next===chatKey)return
  chatKey=next
  updateChat(messages)
  const log=$('log')
  log.replaceChildren()
  if(!messages.length)log.innerHTML='<div class="intro">'+icon('mail')+'<b>No messages yet</b>Say hello while you wait.</div>'
  for(const m of messages){
    const line=el('p','')
    line.append(el('time',new Date(m.time).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})),el('b',m.name+(me===m.id?' (you)':'')),el('span',m.text))
    log.append(line)
  }
  log.scrollTop=log.scrollHeight
}
for(const [id,values] of Object.entries({timer:[0,1,2,3],order:['Random','Join order']})){
  for(const v of values){
    const b=el('button',id==='timer'?(v?v+' min':'Off'):v)
    b.value=v
    b.onclick=()=>send(id,v)
    $(id).append(b)
  }
}
$('less').onclick=()=>send('limit',room.settings.limit-1)
$('more').onclick=()=>send('limit',room.settings.limit+1)
$('add').onclick=()=>send('add')
$('help').onclick=()=>$('guide').showModal()
$('guide').append(document.querySelector('.legalLinks').cloneNode(true))
for(const link of document.querySelectorAll('.legalLinks a')){
  link.onclick=event=>{
    if(event.ctrlKey||event.metaKey||event.shiftKey)return
    event.preventDefault()
    $('legalReader').querySelector('iframe').src=link.href
    $('legalReader').showModal()
  }
}
document.querySelectorAll('.close,.back,.closeBoard').forEach(b=>b.onclick=()=>b.closest('dialog').close())
$('edit').onsubmit=async e=>{
  e.preventDefault()
  if(await send('rename',$('username').value))$('profile').close()
}
$('send').onsubmit=async e=>{
  e.preventDefault()
  const input=$('message'),value=input.value
  if(!value.trim())return
  input.value=''
  input.focus()
  if(!await send('chat',value)&&!input.value)input.value=value
}

let dealId,opened=false,review=false,animation
const descriptions={
  Liberal:'You are a Liberal. Enact five Liberal policies or execute Hitler to win. You know only your own role.',
  Fascist:'You are a Fascist. Enact six Fascist policies or elect Hitler as Chancellor after three Fascist policies. Your allies will be marked on the board.',
  Hitler:'You are Hitler. Survive and get elected Chancellor after three Fascist policies, or help enact six Fascist policies.'
}
function clearCards(){
  for(const img of [$('portrait'),$('membership')]){
    img.removeAttribute('src')
    img.alt=''
  }
}
function displayDeal(game,own){
  if(dealId!==game?.id){
    clearTimeout(animation)
    closeDecision()
    revealedRound=0
    actionKey=''
    $('decisions').replaceChildren()
    $('events').replaceChildren()
    $('outcome').close()
    $('message').placeholder='Type a message…'
    $('send').querySelector('button').disabled=false
    document.querySelectorAll('#tracks .placed').forEach(card=>card.remove())
    dealId=game?.id
    opened=review=false
    setChat(!!game,false)
    lastSeen=''
    $('unread').textContent=''
    $('message').value=''
    $('stage').className=''
    $('confirm').hidden=true
    $('zoom').close()
    $('end').close()
    $('profile').close()
    clearCards()
    $('brief').textContent=''
    window.scrollTo(0,0)
  }
  if(game?.result&&review){
    review=opened=false
    clearCards()
  }
  $('controls').hidden=false
  const board=game?.board&&!review
  document.body.className=!game?'':board?'playing':'dealing'
  const controls=$('controls')
  const nav=document.querySelector('nav')
  if(board&&controls.parentNode!==nav){
    nav.append(controls)
    $('review').textContent='My cards'
    $('reset').textContent='•••'
    $('reset').title='End game'
    $('reset').setAttribute('aria-label','End game')
    $('help').textContent='Guide'
    $('status').textContent='Connected'
  }else if(!board&&controls.parentNode===nav){
    $('notice').before(controls)
    $('review').textContent='View my cards'
    $('reset').textContent='End game'
    $('help').innerHTML=icon('book')+'Game guide'
  }
  if(!game)return
  $('reset').hidden=!own
  $('review').hidden=!board
  if(board){
    renderPile('draw',game.drawCount??17)
    renderPile('discard',game.discardCount??0)
    if($('tracks').dataset.deal!==game.id){
      $('tracks').dataset.deal=game.id
      buildTracks(game)
      window.scrollTo(0,0)
    }
    renderMatch(game,own)
    return
  }
  const n=room.people.length
  const waiting=game.confirmed&&!review
  $('privateName').textContent=room.people.find(p=>p.id===room.me).name+' · Private'
  $('progress').textContent=game.ready+' of '+n+' confirmed'
  $('openCard').hidden=opened||waiting
  if(waiting){
    $('stage').className='sealed'
    $('brief').textContent='Role confirmed. Waiting for the other players…'
    $('confirm').hidden=true
    $('review').hidden=false
  }else if(!opened){
    $('stage').className=''
    $('brief').textContent='Make sure only you can see your screen.'
  }
}
$('openCard').onclick=()=>{
  if(!room?.game||opened)return
  opened=true
  const {role}=room.game
  $('portrait').alt='Your secret role is '+role
  $('portrait').src=room.game.card
  const party=role==='Liberal'?'Liberal':'Fascist'
  $('membership').src='images/membership/party-membership-'+party.toLowerCase()+'.png'
  $('membership').alt='Party membership: '+party
  $('openCard').hidden=true
  $('brief').textContent=''
  const instant=review||matchMedia('(prefers-reduced-motion: reduce)').matches
  $('stage').className=instant?'revealed':'opened'
  const showDetails=()=>{
    $('brief').textContent=descriptions[role]+(role==='Hitler'?(room.people.length<=6?' You know the Fascist.':' The Fascists know you. You do not know them.'):'')
    $('confirm').textContent=review?'Hide cards':'Confirm role'
    $('confirm').hidden=false
    $('confirm').focus({preventScroll:true})
  }
  if(instant)showDetails()
  else animation=setTimeout(showDetails,2050)
}
$('review').onclick=()=>{
  if(!room?.game)return
  review=true
  opened=false
  displayDeal(room.game,room.me===room.host)
  $('openCard').click()
  window.scrollTo(0,0)
}
$('confirm').onclick=async()=>{
  if(!room?.game)return
  if(!review&&!await send('confirm',room.game.id))return
  review=opened=false
  $('confirm').hidden=true
  $('stage').className='sealed'
  clearCards()
  $('brief').textContent=''
  if(room)displayDeal(room.game,room.me===room.host)
}
$('start').onclick=()=>send('start')
$('reset').onclick=()=>$('end').showModal()
$('discard').onclick=()=>send('reset',room?.game?.id)
function renderPile(name,count){
  const stack=$(name+'Stack')
  if(stack.childElementCount===count&&$(name+'Count').textContent===String(count))return
  $(name+'Count').textContent=count
  stack.replaceChildren(...Array.from({length:count},(_,i)=>{
    const card=new Image()
    card.alt=''
    card.src='images/policies/policy-back.png'
    card.style.setProperty('--level',i)
    return card
  }))
}
function buildTracks(game){
  const n=game.seats.length
  const bracket=n<=6?'5-6':n<=8?'7-8':'9-10'
  $('fascistBoard').src='images/boards/board-fascist-'+bracket+'.png'
  $('fascistBoard').alt='Fascist board for '+bracket+' players'
  const descriptions=[
    'Five Liberal policies win the game. Three failed governments enact the top policy without a presidential power.',
    game.powers.map((power,i)=>power?(i+1)+' · '+power:null).filter(Boolean).join('   /   ')
  ]
  document.querySelectorAll('button.track').forEach((track,i)=>{
    track.onclick=()=>{
      $('boardTitle').textContent=i?'Fascist · '+bracket+' players':'Liberal'
      const copy=el('div','','track')
      for(const img of track.children){
        const duplicate=img.cloneNode()
        duplicate.removeAttribute('id')
        copy.append(duplicate)
      }
      $('boardDetail').replaceChildren(copy)
      $('boardInfo').textContent=descriptions[i]
      $('zoom').showModal()
      $('boardDetail').scrollLeft=0
    }
  })
}
const phaseNames={
  nominate:'Nomination',vote:'Election',discard:'Legislation',enact:'Legislation',
  veto:'Veto request',investigate:'Investigation',membership:'Party membership',
  peek:'Policy peek',special:'Special election',execute:'Execution',finished:'Game over'
}
function playerName(id){return room.people.find(p=>p.id===id)?.name??''}
function policyImage(policy){
  const img=new Image()
  img.src='images/policies/policy-'+policy.toLowerCase()+'.png'
  img.alt=policy+' policy'
  return img
}
function paintBoards(g){
  const marker=document.querySelector('#tracks .marker')
  marker.style.left=(35.74+g.tracker*9.18)+'%'
  marker.alt='Election tracker '+g.tracker+' of 3'
  document.querySelectorAll('button.track').forEach((track,index)=>{
    const side=index?'Fascist':'Liberal'
    track.setAttribute('aria-label','Enlarge '+side+' board, '+g[side]+' policies')
    const placed=track.querySelectorAll('.placed').length
    for(let j=placed;j<g[side];j++){
      const card=policyImage(side)
      card.className='placed'
      card.style.left=((index?9.9:16.8)+13.6*j)+'%'
      track.append(card)
    }
  })
}
let actionKey='',clockOffset=0
function countdown(){
  const g=room?.game
  if(!g?.deadline||g.phase!=='vote')return
  const seconds=Math.max(0,Math.ceil((g.deadline-Date.now()-clockOffset)/1000))
  $('timerReadout').textContent=seconds?'Discuss · '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'Time up · Cast your vote'
  $('modalTime').textContent=$('timerReadout').textContent
  $('timerReadout').textContent=seconds?Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'):'Time up'
}
setInterval(countdown,500)
function play(g,choice){
  if(!room||room.game?.id!==g.id||room.game.turn!==g.turn)return
  const controls=document.querySelectorAll('#decisions button,#takeTurn')
  for(const b of controls)b.disabled=true
  send('move',{id:g.id,turn:g.turn,choice}).then(ok=>{
    if(!ok)for(const b of controls)b.disabled=false
  })
}
let revealedRound=0,openDelay
function closeDecision(){
  clearTimeout(openDelay)
  $('execution').close()
  $('decision').close()
}
function openDecision(){
  clearTimeout(openDelay)
  if(!room?.game?.active||review||document.querySelector('dialog[open]'))return
  if(getComputedStyle($('compact')).display!=='none')return
  $('decision').showModal()
  $('decision').scrollTop=0
}
$('takeTurn').onclick=openDecision
function ballotImage(yes){
  const img=new Image()
  img.src='images/ballots/vote-'+(yes?'yes':'no')+'.png'
  img.alt=yes?'Ja (yes)':'Nein (no)'
  return img
}
// The illustrated fallback stays behind a Discord photo if one is available.
function seatArt(index){
  const hair=['#543325','#402c22','#27201f','#793e28','#c48643','#5b3628','#25201d','#ab572f','#ddaa63','#422b25'][index]
  const skin=['#ffc690','#e6a26e','#bc7750','#ffce98','#f4b780'][index%5]
  const coat=['#69704a','#93412c','#345867','#3b4745','#70444d'][index%5]
  const styles=[
    'M22 39Q16 13 39 9Q75 -2 79 33L78 45Q71 41 64 25Q48 40 27 34L24 45Z',
    'M21 43Q12 24 24 19Q21 8 39 10Q53 -1 62 9Q80 6 76 22Q87 29 77 45L71 32Q44 36 31 24L24 44Z',
    'M22 43Q10 12 45 8Q79 4 79 42L74 45L69 28L32 26L25 44Z',
    'M20 43Q10 13 38 10Q47 2 67 6L63 11Q82 13 77 43L72 40L66 25Q42 37 30 29L24 44Z'
  ]
  const long=[0,3,6,9].includes(index)
  const glasses=[1,5,8].includes(index)
  const art=el('div','','illustration')
  art.innerHTML=`<svg viewBox="0 0 100 100" aria-hidden="true">
    ${long?'<path fill="'+hair+'" d="M48 9Q18 7 18 43Q14 62 9 70Q11 83 41 81H73Q93 79 90 65Q82 51 81 35Q80 7 48 9Z"/>':''}
    <path fill="${coat}" d="M9 105Q9 75 44 72H56Q91 75 91 105Z"/>
    <path fill="${skin}" d="M41 58H59V76L50 84L41 76Z"/>
    <path fill="#ffe6bd" d="M40 70L50 81L60 70L66 74L59 88L50 82L41 88L34 74Z"/>
    <g fill="${skin}"><circle cx="25" cy="46" r="7"/><circle cx="75" cy="46" r="7"/><rect x="23" y="15" width="54" height="56" rx="26"/></g>
    <path fill="${hair}" d="${styles[index%4]}"/>
    <g fill="#29201e"><ellipse cx="39" cy="44" rx="2.8" ry="4"/><ellipse cx="61" cy="44" rx="2.8" ry="4"/></g>
    <g fill="none" stroke-linecap="round" stroke-width="2.3">
      <path stroke="#b36549" d="M50 46L48 51H51"/>
      <path stroke="#663727" d="M43 57Q50 63 57 57"/>
      ${glasses?'<g stroke="#372b28"><circle cx="38" cy="44" r="9"/><circle cx="62" cy="44" r="9"/><path d="M47 44H53M29 43L24 41M71 43L76 41"/></g>':''}
    </g>
    ${index===2||index===7?'<path fill="'+hair+'" d="M35 60Q42 50 50 54Q58 50 65 60Q54 62 50 58Q46 62 35 60Z"/>':''}
  </svg>`
  return art
}

function decorateSeat(row,g,id,reveal,role){
  const seat=el('div','','seatCard')
  const portrait=el('div','','portrait')
  const avatar=row.querySelector('.avatar')
  avatar.replaceChildren(seatArt(room.people.findIndex(p=>p.id===id)),...avatar.querySelectorAll('img'))
  portrait.append(avatar)
  const labels=[row.title]
  if(id===room.me){
    row.classList.add('mine')
    portrait.append(el('strong','YOU','youTag'))
    labels.push('You')
  }
  const title=el('div','','office')
  if(g.dead.includes(id)){
    row.classList.add('eliminated')
    title.textContent='Out'
    labels.push('Eliminated')
  }else if(id===g.president||id===g.nominee){
    title.textContent=id===g.president?'President':'Chancellor'
    labels.push(title.textContent)
  }
  if(g.ballot&&Object.hasOwn(g.ballot.votes,id)){
    const yes=g.ballot.votes[id]
    const card=ballotImage(yes)
    card.className='ballot'
    if(reveal)card.classList.add('reveal')
    card.title='Round '+g.ballot.round+' · '+card.alt
    card.setAttribute('aria-label',card.title)
    portrait.append(card)
  }
  seat.append(portrait,row.querySelector('b'))
  if(role){
    const banner=el('div','','roleBanner '+role)
    if(role!=='Liberal')banner.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" fill-rule="evenodd" d="M12 1C0 1 -2 17 6 18V22H9V19H11V22H13V19H15V22H18V18C26 17 24 1 12 1ZM4 12a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0 -6.6 0M13.4 12a3.3 3.3 0 1 0 6.6 0a3.3 3.3 0 1 0 -6.6 0M12 15L10 18H14Z"/></svg>'
    banner.append(role)
    seat.append(banner)
    labels.push(role)
  }
  row.append(title,seat)
  row.tabIndex=0
  row.title=labels.join(' · ')
  row.setAttribute('role','group')
  row.setAttribute('aria-label',row.title)
}
function renderHistory(g){
  const groups=[]
  for(const line of g.history){
    const round=line.match(/^Round (\d+) · (.*)$/)
    if(round)groups.unshift({title:'Round '+round[1],entries:[]})
    if(!groups.length)groups.push({title:'Round 1',entries:[]})
    groups[0].entries.push(round?round[2]:line)
  }
  const log=$('events')
  log.replaceChildren()
  if(!groups.length)log.append(el('li',playerName(g.president)+' is the first President.'))
  for(const group of groups){
    const item=el('li','')
    item.append(el('strong',group.title))
    for(const entry of group.entries){
      if(/^(Elected|Rejected) · /.test(entry)){
        const [result,tally,...votes]=entry.split(' · ')
        const details=el('details','')
        details.append(el('summary',result+' · '+tally),el('p',votes.join(' · ')))
        item.append(details)
      }else item.append(el('p',entry))
    }
    log.append(item)
  }
}
function renderMatch(g,own){
  const {phase,active,round,ballot}=g
  const p=playerName(g.president),c=playerName(g.nominee)
  $('compactPhase').textContent=g.result?g.result.winner+' victory':phaseNames[phase]
  $('compactCount').textContent=g.Liberal+' L · '+g.Fascist+' F'
  $('message').disabled=$('send').querySelector('button').disabled=g.muted
  $('message').placeholder=g.muted?'Chat paused':'Type a message…'
  $('reset').hidden=!own||!!g.result
  $('review').hidden=!!g.result
  $('controls').hidden=!!g.result
  clockOffset=g.serverTime-Date.now()
  if(g.deadline)countdown()
  else $('modalTime').textContent=$('timerReadout').textContent=''
  $('participation').textContent=phase==='vote'?g.voted+'/'+(g.seats.length-g.dead.length)+' voted':''
  $('modalVotes').textContent=$('participation').textContent
  const key=[g.id,g.turn,active,g.result&&own].join('/')
  if(key===actionKey)return
  actionKey=key
  closeDecision()
  $('zoom').close()
  paintBoards(g)
  $('session').className=g.result?'victory '+g.result.winner:active?'acting':''
  $('round').textContent=g.result?'Final result':'Round '+round+' · '+phaseNames[phase]
  const prompts={
    nominate:'Choose a Chancellor to nominate.',
    vote:'Vote on President '+p+' and Chancellor '+c+'.',
    discard:'Discard one policy. Pass the other two to '+c+'.',
    enact:'Choose the policy to enact.'+(g.canVeto?' You may request a veto.':''),
    veto:'Discard both policies and advance the election tracker?',
    peek:'Next three policies, from left to right. Only you see these.',
    investigate:'Choose a player to inspect their party membership.',
    membership:playerName(g.membership?.id)+' belongs to the '+g.membership?.party+' party.',
    special:'Choose the next President for one special election.',
    execute:'Choose a player to execute. Their role will stay secret unless they are Hitler.'
  }
  const waiting={
    nominate:p+' is nominating a Chancellor.',
    vote:g.myVote===undefined?'Waiting for the ballots.':'You voted '+(g.myVote?'Ja':'Nein')+'. Waiting for the other ballots.',
    discard:p+' is discarding one policy.',
    enact:c+' is choosing a policy.',
    veto:p+' is considering the veto.',
    peek:p+' is viewing the next three policies.',
    investigate:p+' is choosing whom to investigate.',
    membership:p+' is reviewing a party membership.',
    special:p+' is choosing a temporary President.',
    execute:p+' is choosing whom to execute.'
  }
  const title=g.result?g.result.winner+' victory':phase==='vote'?p+' & '+c:
    active?'Your turn':waiting[phase]
  $('headline').textContent=title
  $('headline').title=g.result?.reason??title
  if(g.result){
    $('reason').textContent=g.result.reason
    $('score').textContent='Liberal '+g.Liberal+'/5   ·   Fascist '+g.Fascist+'/6'
    $('outcomeTitle').textContent=title
    $('outcome').className=g.result.winner
    if(!document.querySelector('dialog[open]')&&getComputedStyle($('compact')).display==='none')$('outcome').showModal()
  }
  renderHistory(g)
  const actions={nominate:'Choose Chancellor',vote:'Cast vote',discard:'Discard a policy',enact:'Enact a policy',
    veto:'Review veto',investigate:'Investigate a player',membership:'View membership',
    peek:'Peek at policies',special:'Choose President',execute:'Choose a player'}
  $('takeTurn').disabled=false
  $('takeTurn').hidden=!active
  $('takeTurn').textContent=actions[phase]??''
  $('returnLobby').hidden=!g.result||!own
  $('returnLobby').onclick=()=>send('reset',g.id)
  const area=$('decisions')
  area.replaceChildren()
  function option(label,choice,img){
    const b=el('button','',img?'picture':'')
    if(img)b.append(img)
    b.append(el('span',label))
    b.onclick=()=>play(g,choice)
    area.append(b)
    return b
  }
  if(!active)return
  $('decisionTitle').textContent=actions[phase]
  $('decisionLabel').textContent='Round '+round+' · '+(g.hand||g.peek||g.membership?'Private':phaseNames[phase])
  $('decisionPrompt').textContent=prompts[phase]
  area.className=g.targets?'targets':phase
  if(g.targets){
    for(const id of g.targets){
      const b=option(playerName(id),id)
      const person=room.people.find(p=>p.id===id)
      b.prepend(avatarFor(person))
      if(phase==='execute')b.onclick=()=>{
        $('targetName').textContent=person.name
        $('confirmTarget').onclick=()=>{
          $('execution').close()
          play(g,id)
        }
        $('execution').showModal()
      }
    }
  }
  if(phase==='vote'){
    for(const yes of [true,false]){
      const img=ballotImage(yes)
      img.alt=''
      option(yes?'Ja · Yes':'Nein · No',yes,img)
    }
  }
  if(g.hand)g.hand.forEach((policy,index)=>option(phase==='discard'?'Discard':'Enact',index,policyImage(policy)))
  if(g.canVeto)option('Request veto','veto')
  if(phase==='veto'){
    option('Accept veto',true)
    option('Refuse veto',false)
  }
  if(g.peek)area.append(...g.peek.map(policyImage))
  if(g.membership){
    const img=new Image()
    img.src='images/membership/party-membership-'+g.membership.party.toLowerCase()+'.png'
    img.alt=g.membership.party+' membership'
    area.append(img)
  }
  if(g.peek||g.membership)option('Done','done')
  // Give the table a moment to reveal the ballot before covering it.
  if(ballot&&ballot.round!==revealedRound)openDelay=setTimeout(openDecision,1250)
  else openDecision()
}

window.addEventListener('pagehide',()=>{
  if(!activity&&!room?.game)navigator.sendBeacon('/room',new Blob([JSON.stringify({token,action:'leave'})],{type:'application/json'}))
})
async function poll(){await send();if(!expired)setTimeout(poll,activity?2000:900)}
poll()



