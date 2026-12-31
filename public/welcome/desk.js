(()=>{
'use strict'
const query=new URLSearchParams(window.reviewQuery)
if(query.has('walk'))return
const fps=60,frames=s=>Math.round(s*fps),clamp=(x,l,h)=>Math.max(l,Math.min(x,h))
const html=document.documentElement, $=q=>document.querySelector(q)
const dark=()=>html.dataset.theme==='dark'
if(query.has('night'))window.setTheme(query.get('night')==='1')
html.classList.add('film-desk')
const player=window.cutReview={start,local:0,shot:null}
let org=query.get('who')==='company',manual=query.has('manual')
let path=['post','empty'].includes(query.get('via'))?query.get('via'):'memo'
let top=query.get('dock')==='top',dragging=false,frame=0,limit=0,clipStart=0,clipEnd=0
let running=false,nowPlaying=0,from=0,pump=0,paint=null,dirty=false,prepared=false,pending=0,urlTimer=0,repin=0
let zoom=false,speed=Number(query.get('speed'))===.5?.5:1,hidden=false
let parts=[],chapters=[],lastLabel='',seen=new Map(),spots={},guides={}
const timecode=f=>{
   const t=Math.floor(f/fps)
   return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')
}
const fontTime=f=>timecode(f)+'.'+String(Math.round(f%fps*1000/fps)).padStart(3,'0')
// The same scene clock drives playback and every chapter jump.
let film
function sequence(){
 parts=[];chapters=[]
 const add=(s,zone,scene,title,meta={})=>{
   const shot={start:frames(s),zone,scene,id:scene,...meta,org,path,mask:manual?0:31,spots}
   parts.push(shot)
   if(title)chapters.push({at:shot.start,title})
 }
 const chapter=(s,title)=>chapters.push({at:frames(s),title})
 add(0,'registration','details','Your details',{step:1})
 add(2,'registration','agency',org?'Your business':'Your agency',{step:2})
 add(4,'registration','created','Account created',{step:2,arrival:true})
 add(5.45,'registration','signed',null,{step:2,arrival:true,signed:true})
 add(7.4,'film','opening','Welcome')
 const from=film.start,next=film.choice
 add(from,'film','film','Three sales')
 chapter(from+film.focus,'A chase is due')
 chapter(from+film.write,'Writing to Alex')
 chapter(from+film.portal,'Buyer portal')
 chapter(from+film.confirmed,'Confirmed')
 chapter(from+film.legal,'Time passing')
 chapter(from+film.late-.32,'Overdue')
 chapter(from+film.call,'Your call')
 add(next,'choice','choices','Your choices')
 add(next+2.8,'choice','reader','Email preview')
 add(next+6,'choice','return',null)
 add(next+7.5,'choice','saving','Saving choices')
 add(next+8.25,'choice','saved',null)
 add(next+8.85,'after','exchange','Choices saved')
 chapter(next+10.75,org?'Working together':'First exchange')
 chapter(next+14.28,org?'Every sale':'The seal')
 let at=next+17.3
 const route=(scene,title,duration,id=scene)=>{
   add(at,'after',scene,title,{id});at+=duration
 }
 if(org){
   route('start','Your first agency',2.2,'invite')
   if(path!=='empty'){
     route('client','Client details',2.2)
     route('client','Set your fee',2.1,'fee')
   }
 }
 if(!org||path!=='empty')route('start','First sale',2.7)
 if(path!=='empty'){
   if(path==='post'){
     route('post','Postcode',2)
     route('post','Find the address',2.4,'results')
   }else{
     route('memo','Memorandum',2)
     route('read','Reading the file',2.4)
   }
   route('draft','Sale details',2.4)
   route('review','Check the sale',2.5)
   route('creating','Adding the sale',3)
 }
 route('hub','Your Hub',3.7)
 limit=frames(at)
}
const svg=(content,size=20)=>'<svg aria-hidden="true" width="'+size+'" height="'+size+'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">'+content+'</svg>'
const icon={
 play:svg('<path d="M6 4.5Q6 2.5 8 3.6L20 11Q21.6 12 20 13L8 20.4Q6 21.5 6 19.5Z" fill="currentColor" stroke="none"/>'),
 pause:svg('<path d="M8 5.5v13m8-13v13" stroke-width="4"/>'),
 back:svg('<path d="M5 5v14M19 5l-10 7 10 7Z"/>'),
 next:svg('<path d="M19 5v14M5 5l10 7-10 7Z"/>'),
 eye:svg('<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3.2"/>',21),
 chevron:svg('<path d="m7 10 5 5 5-5"/>',15),
 zoom:svg('<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.8 4.8M7.6 10.5h5.8m-2.9-2.9v5.8"/>'),
 full:svg('<circle cx="10.5" cy="10.5" r="6.8"/><path d="m16 16 4.8 4.8M7.6 10.5h5.8"/>'),
 pin:svg('<rect x="4" y="2.8" width="16" height="18.4" rx="4"/><path d="M8.5 7h7m-3.5 10v-6m-2.6 2.6L12 11l2.6 2.6"/>'),
 close:svg('<path d="M6.5 6.5 17.5 17.5M17.5 6.5 6.5 17.5"/>'),
 sun:svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
 moon:svg('<path d="M21.1 13a9.25 9.25 0 1 1-10-10.2A7.36 7.36 0 0 0 21.1 13Z"/>'),
 check:svg('<path d="m4 12 5 5L20 6"/>',16),
 launch:svg('<path d="M5 12h14m-5-5 5 5-5 5"/>',17)
}
const btn=(id,label,content=icon[id])=>'<button type="button" id="rv-'+id+'" aria-label="'+label+'" title="'+label+'">'+content+'</button>'
const desk=document.createElement('div')
desk.id='review-dock'
if(query.has('still')){
 desk.style.display='none'
 document.getElementById('tools')?.style.setProperty('display','none','important')
}
desk.innerHTML='<div id="rv-controls" role="region" aria-label="Screenshot controls">'+
 '<div class="rv-head"><button type="button" id="rv-menu" aria-haspopup="dialog" aria-label="Chapters and review options"><span></span>'+icon.chevron+'</button>'+
 '<output id="rv-time" aria-live="off"></output><span id="rv-duration"></span></div>'+
 '<div class="rv-range"><div class="rv-bed"><i></i><div></div></div><input aria-label="Review position" type="range" min="0" step="1" id="rv-range"></div>'+
 '<div class="rv-row"><div>'+btn('pin','Move dock to the top')+btn('zoom','Zoom into four seconds')+'</div>'+
 '<div>'+btn('back','Previous frame')+btn('play','Play')+btn('next','Next frame')+'</div>'+
 '<div>'+btn('speed','Playback speed','1×')+btn('eye','Hide controls for a screenshot')+'</div></div></div>'+
 '<button type="button" id="rv-reveal" aria-label="Show controls" hidden></button>'+
 '<dialog id="rv-sheet" aria-labelledby="rv-title"><div class="rv-cap"><strong id="rv-title">Review</strong>'+btn('theme','Switch theme',icon.moon)+btn('close','Close review options')+'</div>'+
 '<div class="rv-options">'+
 '<div aria-label="Account" role="group"><button data-who="agent">Estate agency</button><button data-who="company">Progression business</button></div>'+
 '<div aria-label="Chases" role="group"><button data-send="all">Automatic</button><button data-send="manual">Manual</button></div>'+
 '<div aria-label="First sale" role="group"><button data-way="memo">Memorandum</button><button data-way="post">Postcode</button><button data-way="empty">Skip to Hub</button></div>'+
 '</div><div id="rv-list" aria-label="Jump to a chapter"></div>'+
 '<a href="?walk=1" id="rv-walk">Try the interactive walkthrough '+icon.launch+'</a></dialog>'
document.body.append(desk)
const by=n=>$('#rv-'+n)
const range=by('range'),sheet=by('sheet'),menu=by('menu'),reveal=by('reveal'),panel=by('controls')
const label=(node,s)=>{node.title=s;node.setAttribute('aria-label',s)}
function loadControls(){
 by('theme').innerHTML=dark()?icon.sun:icon.moon
 by('speed').textContent=speed===1?'1×':'½×'
 label(by('speed'),speed===1?'Play at half speed':'Play at normal speed')
 desk.classList.toggle('rv-top',top)
 label(by('pin'),top?'Move dock to the bottom':'Move dock to the top')
 for(const [key,value] of [['who',org?'company':'agent'],['send',manual?'manual':'all'],['way',path]]){
    for(const item of sheet.querySelectorAll('[data-'+key+']'))item.setAttribute('aria-pressed',String(value===item.dataset[key]))
 }
}
function bindRange(){
 const length=Math.min(limit,frames(4))
 clipStart=zoom?clamp(frame-length/2,0,limit-length):0
 clipEnd=zoom?clipStart+length:limit
 range.min=clipStart;range.max=clipEnd
 const span=clipEnd-clipStart
 $('.rv-bed div').innerHTML=chapters.filter(c=>c.at>clipStart&&c.at<clipEnd).map(c=>'<b style="left:'+100*(c.at-clipStart)/span+'%"></b>').join('')
 const z=by('zoom');z.setAttribute('aria-pressed',zoom);z.innerHTML=zoom?icon.full:icon.zoom
 label(z,zoom?'Show the full timeline':'Zoom into four seconds')
}
function at(list,key,v){
 let i=list.length-1;while(i>0&&list[i][key]>v)i--;return list[i]
}
function updateDock(){
 const chapter=at(chapters,'at',frame)
 if(chapter.title!==lastLabel){
   lastLabel=chapter.title;menu.firstElementChild.textContent=chapter.title
   label(menu,chapter.title+' · Chapters and review options')
 }
 if(zoom&&(frame>clipEnd||frame<clipStart))bindRange()
 range.value=frame
 const t=fontTime(frame)
 range.setAttribute('aria-valuetext',chapter.title+' at '+t)
 by('time').textContent=t
 by('duration').textContent=zoom?'4 s':'/ '+timecode(limit)
 const progress=(frame-clipStart)/(clipEnd-clipStart)
 $('.rv-bed i').style.transform='scaleX('+progress+')'
}

function currentUrl(){
 const u=new URL(window.parent.location.href);u.search='';u.hash=''
 const p=u.searchParams
 p.set('f',frame)
 if(org)p.set('who','company')
 else if(query.get('chapter')==='progression-email')p.set('who','agent')
 if(manual)p.set('manual','1')
 if(path!=='memo')p.set('via',path)
 if(top)p.set('dock','top')
 if(speed!==1)p.set('speed',speed)
 p.set('night',dark()?'1':'0')
 return u.href
}
function remember(wait=225){
 clearTimeout(urlTimer)
 if(!running)urlTimer=setTimeout(()=>{try{window.persistFrame?.(currentUrl())}catch(_){}},wait)
}
function ease(x){x=clamp(x,0,1);return x*x*(3-2*x)}
function handoff(view){
 const item=view==='review'?$('.j-picture'):view==='creating'?$('.j-print'):view==='read'?$('.page-cradle'):null
 if(!item)return
 const r=item.getBoundingClientRect()
 if(!r.width)return
 if(view==='read')guides.thumb={left:r.left+.0696*r.width,top:r.top+.2261*r.height,width:r.width*.2964,height:r.height*.15425}
 else guides[view==='review'?'startPhoto':'endPhoto']=r
}
function progress(k){
 let l=0,h=1
 if(k<=0||k>=1)return clamp(k,0,1)
 for(let i=0;i<12;i++){
    const t=(l+h)/2,s=1-t
    if(3*s*s*t*.25+3*s*t*t*.27+t*t*t<k)l=t
    else h=t
 }
 const t=(l+h)/2
 return 3*(1-t)*(1-t)*t*.8+3*(1-t)*t*t+t*t*t
}
function adjust(shot,x){
 const q=frame/fps
 if(shot.step){
    const join=$('#join')
    join.style.setProperty('--rv-progress',progress((q-1.832)/.52))
    if(shot.scene==='details'){
      const leave=ease((x-1.832)/.168)
      const body=join.querySelector('.auth-stage')
      body.style.opacity=String(1-leave)
      body.style.transform='translateX('+(-10*leave)+'px)'
    }
 }
 $('#room').style.setProperty('--rv-daylight',String(progress((q-film.choice)/.75)))
 const id=shot.scene
 if(shot.step){$('#join').style.opacity='1';if(shot.arrival)player.paintMark?.(q-4)}
 if(id==='signed'||id==='created'){
    $('#join').style.opacity=String(id==='signed'?1-ease((x-1.37)/.56):1)
 }
 if(id==='creating'){
   const a=ease((x-1.12)/.32)
   const labels=document.querySelectorAll('.j-caption>span')
   labels.forEach((el,i)=>{
     const u=i?a:1-a
     el.style.opacity=u;el.style.filter='blur('+(3*(1-u))+'px)';el.style.translate='0 '+(i?5:-5)*(1-u)+'px'
   })
   for(const tick of document.querySelectorAll('.j-filing .tick')){
     const v=ease((x-(tick.closest('.j-mark')?1.12:1.62))/.32)
     tick.style.setProperty('--write',-23+23*v)
     tick.style.opacity=clamp(v*8,0,1)
   }
 }
}
// Pin browser animations to the same clock as the glass, including backwards fills.
function syncMotion(shot,x,scan){
 if(scan)for(const a of document.getAnimations()){
   const target=a.effect?.target
   // The theme wipe runs in real time even when this film frame is paused.
   if(!target||target===html||desk.contains(target)||seen.has(a)||a.constructor.name==='CSSTransition')continue
   let base=0
   if(target.closest('#join')){
     const parent=target.closest('[data-preview][data-state]')
     if(shot.arrival&&(!parent||!target.closest('p,h1,h2')))base=shot.signed?1450:0
     if(shot.step===2&&!shot.arrival&&target.closest('.auth-brand,.auth-title'))base=2000
   }else if(target.id==='go')base=(shot.start/60-6.82)*1000
   else if(target.closest('.j-mark .tick'))base=-1120
   else if(target.closest('.j-echo .tick'))base=-1620
   else if(target.id==='tools'){
      if(shot.scene==='film')base=-film.end*1000
     else if(shot.scene!=='choices'&&shot.scene!=='return')base=2000
   }
   else if(target.closest('.glass-reader')&&shot.scene!=='reader')base=shot.scene==='choices'?0:1500
   else if(target.closest('.choice,.brief,.commit')&&shot.scene!=='choices'&&shot.scene!=='saved')base=1800
   seen.set(a,base)
   a.pause()
 }
 for(const [a,base] of seen){
   if(!a.effect?.target?.isConnected||a.playState==='idle'){seen.delete(a);continue}
   const ms=Math.max(0,x*1000+base)
   if(a.currentTime!==ms)a.currentTime=ms
 }
}
function draw(f,force=false){
 if(!prepared)return
 const prev=frame
 frame=clamp(Math.round(f),0,limit)
 const shot=at(parts,'start',frame)
 const changed=shot!==player.shot
 if(!changed&&!force&&frame===prev)return
 const x=(frame-shot.start)/fps
 const before=player.shot
 player.local=x
 if(changed){
    if(before&&before.path===path&&before.org===org)handoff(before.scene)
    player.shot=shot
    shot.project={...guides}
    seen.clear()
    player.mount(shot)
    if(shot.scene==='draft'&&path==='memo'&&guides.thumb){
      const tile=$('.new-property .photo')
      if(tile){
        const a=guides.thumb,b=tile.getBoundingClientRect()
        const dx=a.left+a.width/2-b.left-b.width/2,dy=a.top+a.height/2-b.top-b.height/2
        tile.animate([{transform:'translate3d('+dx+'px,'+dy+'px,0) scale('+a.width/b.width+','+a.height/b.height+')'},{transform:'none'}],{duration:510,easing:'cubic-bezier(.19,.82,.25,1)',fill:'backwards'})
      }
    }
    for(const el of document.querySelectorAll('#join input,#app input,#journey-home input')){el.readOnly=true;el.tabIndex=-1}
    if(document.activeElement?.id!=='theme'&&!desk.contains(document.activeElement))document.activeElement?.blur()
 }
 paint(shot,x,frame/fps,changed)
 adjust(shot,x)
 syncMotion(shot,x,changed||force||x<.7||shot.step||frame%10===0)
 updateDock()
 if(!running)remember()
 if(changed){
    cancelAnimationFrame(repin)
    repin=requestAnimationFrame(()=>{
       if(player.shot!==shot)return
       window.inExchange?.measure()
       window.glassAlign?.()
       paint(shot,player.local,frame/fps,false)
       syncMotion(shot,player.local,true)
    })
 }
}
function playLabel(){
 const p=by('play')
 p.innerHTML=running?icon.pause:icon.play
 label(p,running?'Pause':frame===limit?'Replay':'Play')
}
function pause(){
 if(!running)return
 running=false;cancelAnimationFrame(pump);playLabel()
 syncMotion(player.shot,player.local,true)
 remember()
}
function tick(now){
 if(!running)return
 draw(from+frames((now-nowPlaying)*.001*speed))
 if(frame>=limit)pause()
 else pump=requestAnimationFrame(tick)
}
function toggle(){
 if(running){pause();return}
 if(!prepared)return
 if(frame>=limit){zoom=false;bindRange();draw(0)}
 running=true;nowPlaying=performance.now();from=frame
 clearTimeout(urlTimer);playLabel();pump=requestAnimationFrame(tick)
}
function seek(next){
 pause();draw(next);playLabel()
}
function precision(){
 zoom=!zoom;bindRange();updateDock()
}
function clean(v){
 if(v){pause();sheet.close();remember(0)}
 hidden=v;panel.hidden=v;reveal.hidden=!v
 if(v)reveal.focus({preventScroll:true})
 else by('eye').focus({preventScroll:true})
}
function scrub(e){
 pause()
 const dest=Number(e.target.value)
 seek(dest)
}
function listChapters(){
 const current=at(chapters,'at',frame)
 const b=by('list')
 b.innerHTML=chapters.map(c=>'<button type="button" data-jump="'+c.at+'" aria-pressed="'+(current===c)+'"><span>'+timecode(c.at)+'</span>'+c.title+(c===current?icon.check:'')+'</button>').join('')
 const focus=b.querySelector('[aria-pressed=true]')
 b.scrollTop=focus.offsetTop-Math.max(28,(b.clientHeight-focus.offsetHeight)/2)
}
function change(action){
 const shot=player.shot
 const local=frame-shot.start
 const oldPath=path
 if(action.who)org=action.who==='company'
 if(action.send)manual=action.send==='manual'
 if(action.way)path=action.way
 guides={};spots={};sequence();loadControls()
 const match=parts.find(p=>p.id===shot.id)
 let go=match?match.start+local:parts.find(p=>p.zone==='after'&&p.scene==='start').start+40
 if(action.way&&oldPath!==path){
   const next=parts.find(p=>p.id===(path==='empty'?'hub':path))
   if(next)go=next.start+60
 }
 zoom=false;bindRange();draw(go,true);listChapters();remember()
}
function start(render,timing){
 film=timing
 paint=render
 player.repaint=redraw
 sequence();prepared=true
 const init=query.has('f')?Number(query.get('f')):frames(1.15)
 frame=Number.isFinite(init)?clamp(Math.round(init),0,limit):0
 bindRange();loadControls();draw(frame,true);playLabel()
 desk.classList.add('rv-ready')
 requestAnimationFrame(()=>syncMotion(player.shot,player.local,true))
 document.fonts.ready.then(()=>redraw())
}
function redraw(){
 if(!prepared)return
 window.inExchange?.measure()
 window.glassAlign?.()
 draw(frame,true)
}
range.addEventListener('pointerdown',()=>{pause();dragging=true})
range.addEventListener('input',scrub)
range.addEventListener('change',()=>{dragging=false;remember(0)})
window.addEventListener('pointerup',()=>{dragging=false})
by('play').onclick=toggle
by('eye').onclick=()=>clean(true)
reveal.onclick=()=>clean(false)
by('zoom').onclick=()=>{pause();precision()}
by('speed').onclick=()=>{
 speed=speed===1?.5:1
 if(running){nowPlaying=performance.now();from=frame}
 loadControls();remember()
}
by('pin').onclick=()=>{top=!top;loadControls();remember()}
by('theme').onclick=()=>window.switchThemeFrom(by('theme'))
window.refreshDeskTheme=()=>{loadControls();remember()}
menu.onclick=()=>{if(prepared){pause();sheet.showModal();listChapters()}}
by('close').onclick=()=>sheet.close()
sheet.onclick=e=>{
 if(e.target===sheet){
  const r=sheet.getBoundingClientRect()
  if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)sheet.close()
 }
 const item=e.target.closest('button')
 if(!item)return
 const data=item.dataset
 if(data.jump){
   sheet.close();zoom=false;bindRange();seek(+data.jump)
 }else if(data.way||data.who||data.send)change(data)
}
for(const [name,d] of [['back',-1],['next',1]]){
 let interval=0,timeout=0,handled=false
 const el=by(name)
 el.onclick=e=>{if(!e.detail||!handled)seek(frame+d);handled=false}
 const stop=()=>{clearInterval(interval);clearTimeout(timeout)}
 el.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return
   stop();el.setPointerCapture(e.pointerId);pause()
   handled=true;seek(frame+d)
   timeout=setTimeout(()=>{interval=setInterval(()=>seek(frame+d),67)},360)
 }
 el.onlostpointercapture=el.onpointerup=el.onpointercancel=stop
 window.addEventListener('blur',stop)
}
document.addEventListener('keydown',e=>{
 if(e.metaKey||e.ctrlKey||e.altKey||sheet.open)return
 if(e.key==='Tab'){
    const links=[...document.querySelectorAll('#theme,#review-dock button,#review-dock input')].filter(n=>n.getClientRects().length&&!n.closest('[inert]'))
    const i=links.indexOf(document.activeElement),n=links.length
    if(n)links[i<0?(e.shiftKey?n-1:0):(i+(e.shiftKey?-1:1)+n)%n].focus({preventScroll:true})
    e.preventDefault();return
 }
 if(e.key===' '&&e.target.tagName==='BUTTON'&&e.target!==reveal)return
 if(hidden){if(['Escape',' ','h','Enter'].includes(e.key)){e.preventDefault();clean(false)}return}
 switch(e.key){
 case 'ArrowLeft':case 'ArrowRight':seek(frame+(e.shiftKey?60:1)*(e.key==='ArrowRight'?1:-1));break
 case 'Home': seek(0);break
 case 'End': seek(limit);break
 case ' ':toggle();break
 case 'z':pause();precision();break
 case 'h':clean(true);break
 default: return
 }
 e.preventDefault()
},true)
document.addEventListener('visibilitychange',()=>{if(document.hidden)pause();else redraw()})
window.addEventListener('resize',()=>{guides={};spots.choice=spots.eye=null;requestAnimationFrame(redraw)})
document.addEventListener('scroll',e=>{
 if(desk.contains(e.target)||!prepared||!['choice','after'].includes(player.shot.zone))return
 cancelAnimationFrame(pending);pending=requestAnimationFrame(redraw)
},true)
for(const type of ['click','pointerdown','mousedown','submit','focusin','contextmenu','dblclick']){
 document.addEventListener(type,e=>{
   if(desk.contains(e.target)||e.target.closest?.('header #theme'))return
   if(type!=='focusin'&&type!=='pointerdown')e.preventDefault()
   e.stopImmediatePropagation()
 },true)
}
})()
