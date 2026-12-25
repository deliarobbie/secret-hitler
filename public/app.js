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
function setChat(expanded){
  $('chatTab').setAttribute('aria-expanded',expanded)
  if(!expanded||!room)return
  updateChat(room.messages)
  $('log').scrollTop=$('log').scrollHeight
  $('message').focus({preventScroll:true})
}
$('chatTab').onclick=()=>setChat($('chatTab').getAttribute('aria-expanded')!=='true')
$('chatPanel').onkeydown=e=>{
  if(e.key==='Escape'&&room?.game){
    setChat(false)
    $('chatTab').focus()
  }
}
function render(){
  const {me,host,people,settings,messages}=room
  const own=me===host,n=people.length
  $('compactPhase').textContent=room.game?(room.game.board?'At the table':'Role reveal'):'Lobby'
  $('compactCount').textContent=room.game&&!room.game.board
    ?room.game.ready+'/'+n+' confirmed'
    :n+(n===1?' player':' players')
  $('status').className='online'
  $('status').textContent=activity?'Discord Activity':'Local session'
  $('message').disabled=false
  const game=room.game
  displayDeal(game,own)
  const key=JSON.stringify([me,host,people,settings,game?.id,game?.board])
  if(previous!==key){
    previous=key
    $('count').textContent=game?n+' seats':n+' / '+settings.limit
    const list=$('list')
    list.replaceChildren()
    const roster=game?.board?game.seats.map(id=>people.find(p=>p.id===id)):people
    for(const p of roster){
      const row=el('div','','row')
      const avatar=el('span','','avatar a'+p.face)
      avatar.innerHTML='<span></span>'
      if(p.avatar){
        const photo=new Image()
        photo.alt=''
        photo.onerror=()=>photo.remove()
        photo.src=p.avatar
        avatar.append(photo)
      }
      row.append(avatar,el('b',p.name))
      if(game){
        row.title=p.name
        const role=p.id===me?game.role:game.known?.[p.id]
        if(p.id===me)row.append(el('small','You'))
        if(role)row.append(el('span',role,'badge '+role))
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
document.querySelectorAll('.close,.back').forEach(b=>b.onclick=()=>b.closest('dialog').close())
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
    dealId=game?.id
    opened=review=false
    setChat(false)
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
  const board=game?.board&&!review
  document.body.className=!game?'':board?'playing':'dealing'
  if(!game)return
  $('reset').hidden=!own
  $('review').hidden=!board
  if(board){
    // A lobby started before pile counts were added only supports the opening setup.
    renderPile('draw',game.drawCount??17)
    renderPile('discard',game.discardCount??0)
    if($('tracks').dataset.deal!==game.id){
      $('tracks').dataset.deal=game.id
      buildTracks(game)
      window.scrollTo(0,0)
    }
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
    'Five Liberal policies win the game. The election tracker starts at zero.',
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
window.addEventListener('pagehide',()=>{
  if(!activity&&!room?.game)navigator.sendBeacon('/room',new Blob([JSON.stringify({token,action:'leave'})],{type:'application/json'}))
})
async function poll(){await send();if(!expired)setTimeout(poll,activity?2000:900)}
poll()



