(()=>{
'use strict'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const world=$('#world'), stage=$('#stage'), orb=$('#orb'), cv=$('canvas'), spare=$('#backup'), room=$('#room div')
const welcome=$('#welcome'), heads=$('#heads'), hub=$('#hub'), close=$('#close'), go=$('#go'), skip=$('#skip'), next=$('#next'), theme=$('#theme'),choose=$('#choose'),handover=$('#handover-action'),tools=$('#tools')
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
// Film seconds, shared by live playback, scrubbing and chapter jumps.
const film={
 start:10,end:22.45,choice:33.45,
 focus:2.32,mail:4.72,write:5.12,portal:9.26,press:10.955,confirmed:12.48,
 clear:13.92,legal:14.94,late:17.60,hub:18.40,call:20.74
}
const quietFrames=[1.78,4.45,8.94,10.46,12.02,13.59,14.61,17.2,18.13,20.12,film.end]
const clamp=n=>Math.min(1,Math.max(0,n)),mix=(a,b,k)=>a+(b-a)*k, sin=Math.sin,cos=Math.cos,pi=Math.PI
const ease=v=>v*v*(3-2*v),smooth=(t,a,b)=>ease(clamp((t-a)/(b-a)))
const out=v=>1-(1-v)**4, flow=v=>v*v*v*(v*(v*6-15)+10)
const bump=(v,c,w)=>Math.exp(-(((v-c)/w)**2))
const fixed=n=>n.toFixed(3)
const applied=new WeakMap()
function style(el,key,s){
 let record=applied.get(el)
 if(!record){record={};applied.set(el,record)}
 if(record[key]===s)return
 record[key]=s;el.style[key]=s
}
function alpha(el,n){let m=clamp(n);style(el,'opacity',m===1?'1':m===0?'0':fixed(m));style(el,'visibility',m<.001?'hidden':'visible')}
function blur(el,n){style(el,'filter',!economise&&n>.06?'blur('+n.toFixed(1)+'px)':'none')}
function place(el,x,y,k=1,r=0,rx=0,ry=0){
 style(el,'transform','translate3d('+fixed(x)+'px,'+fixed(y)+'px,0) rotateZ('+fixed(r)+'deg) rotateY('+fixed(ry)+'deg) rotateX('+fixed(rx)+'deg) scale('+fixed(k)+')')
}
function interactive(el,y){if(el.inert===y)el.inert=!y;style(el,'pointerEvents',y?'auto':'none')}
function stack(el,n){style(el,'zIndex',String(n))}
// Draw the two arms separately in the forward direction. Geometry lives in
// the film, so a form tick's hover or transition styles cannot hide this one.
function checkmark(box,t,at,d=.45,y=0){
 const mark=box.querySelector('.proof')
 if(!mark)return
 const u=quiet?1:clamp((t-at)/d)
 const left=clamp(u/.39),right=clamp((u-.368)/.632)
 const f=left*(1.37-.37*left),q=1-(1-right)**2
 const ink=mark.firstElementChild
 const coords='M4 12L'+fixed(4+5*f)+' '+fixed(12+5*f)+(right?'L'+fixed(9+11*q)+' '+fixed(17-11*q):'')
 if(ink.getAttribute('d')!==coords)ink.setAttribute('d',coords)
 alpha(mark,smooth(u,0,.145))
 place(mark,0,y+.82*bump(u,.39,.086)-.33*bump(u,.91,.09),1-.048*bump(u,.405,.12)+.046*bump(u,.79,.156))
}
function ribbon(el,v){el.style.setProperty('--phase',(-110+222*v).toFixed(1)+'%')}
function blend(arr,b,n){return arr.map((x,j)=>mix(x,b[j],n))}
function path(t,stops){
 if(t<=stops[0][0])return stops[0].slice(1)
 for(let i=1;i<stops.length;i++){
 const a=stops[i-1],b=stops[i]
 if(t<=b[0]){
 const p=stops[i-2]||a,c=stops[i+1]||b,h=b[0]-a[0],u=clamp((t-a[0])/h)
 return a.slice(1).map((x,j)=>{
 j++
 const y=b[j],d=y-x
 const m0=(x-p[j])*d>0?h*(y-p[j])/(b[0]-p[0]):0
 const m1=(c[j]-y)*d>0?h*(c[j]-x)/(c[0]-a[0]):0
 return mix(x,y,ease(u))+u*(1-u)*((1-u)*m0-u*m1)
 })
 }}
 return stops[stops.length-1].slice(1)
}
let H=620,W=0,wide=false,scale=1,bodyX=0,copyX=0,low,top,fileY,dueY,paperY,buyerY,legalY,hubY,startY,endY,opening
let drawn=-1,quiet=reduce.matches,mode='idle',moment=0,index=0,age=0,elapsed=0,origin=0,phase=0,last=0,raf=0,ready=false,economise=false
function layout(){
 drawn=-1
 const w=stage.clientWidth,h=stage.clientHeight
 wide=(w>835&&w/h>1.22)||(w/h>1.45&&w>=570)
 world.classList.toggle('wide',wide)
 W=wide?840:352
 scale=Math.max(.32,Math.min(wide?(w-40)/W:(w-32)/W,h/(quiet?594:510),wide?1.45:1.21))
 H=Math.min(744,h/scale)
 world.style.height=H+'px'
 // A larger print surface for low density screens, at the same logical size.
 const detail=devicePixelRatio<1.55&&scale>1.04&&CSS.supports('zoom','2')?2:1
 world.style.zoom=String(detail)
 world.style.transform='translate(-50%,-50%) scale('+(scale/detail)+')'
 bodyX=wide?214:0;copyX=wide?-208:0
 low=H-18-Math.max(0,H-530)*.13-(quiet?58:0)
 top=wide?H*.46:Math.min(56,H*.061)
 fileY=low-271;paperY=low-296;hubY=low-(wide?255:268)
 // Both expansions retain the top edge of the property's list row.
 dueY=fileY
 legalY=fileY+30
 buyerY=paperY
 const introH=welcome.offsetHeight
 opening=wide?(H-introH)/2:H-introH-34-(H-510)*.1
 startY=wide?H*.49:opening*.478
 endY=wide?(hubY+32)/2:(hubY+top+69)/2
 direct()
 if(mode==='trust')anchor()
 wake()
}
function dayTheme(){return document.documentElement.dataset.theme==='light'}
function setThemeLabel(){theme.setAttribute('aria-label',dayTheme()?'Dark mode':'Light mode')}
theme.onclick=()=>switchThemeFrom(theme)
window.refreshWelcomeTheme=()=>{
 setThemeLabel()
 // Welcome owns its theme inside the frame, independently of the app shell.
 for(const lens of all('.film-glass'))lens.dispatchEvent(new Event('glass-measure'))
 if(window.cutReview)window.cutReview.repaint?.();else wake()
}
setThemeLabel()
const headings=all('.headline').map(element=>({element,words:[...element.querySelectorAll('span')]}))
const times=[.13,film.focus,film.write,film.portal,film.confirmed,film.legal,film.hub,film.call]
const voice=[
 'Three sales need a follow-up. 14 Rose Lane, 6 The Crescent and 8 Maple Court.',
 'Alex hasn’t confirmed his solicitor. Your follow-up is due.',
 'We follow up on your schedule. Alex gets an email asking him to confirm.',
 'Alex confirms he has instructed his solicitor in his portal.',
 'The reminder clears. Two remain.',
 'At 6 The Crescent, Maple Law has yet to confirm the draft contract pack.',
 'The reply is overdue. Your Hub shows you when to step in.',
 'We’ll keep things moving. You stay in control.'
]
let announced=-1
function announce(i){
 if(quiet&&i<7){
 const transcript=['Three sales need a follow-up. 14 Rose Lane, 6 The Crescent and 8 Maple Court.',voice[1],voice[2],'In his portal, Alex can confirm that he has instructed his solicitor.',voice[3],'14 Rose Lane is ticked off.',voice[4],voice[5],'The deadline passes. The draft contract pack is overdue.',voice[6]]
 const msg=transcript[index]
 if(msg&&$('#narration').textContent!==msg)$('#narration').textContent=msg
 announced=i
 }else if(announced!==i){announced=i;$('#narration').textContent=voice[i]||''}
}
function titles(t){
 let n=-1
 headings.forEach(({element,words},i)=>{
 let a=times[i],b=times[i+1]
 if(t<a||t>b+.06){alpha(element,0);return}
 n=i
 let z=smooth(t,b-.29,b+.03)
 alpha(element,1-z)
 words.forEach(word=>{
 const line=word.parentElement===element.firstElementChild?0:1
 const u=out(clamp((t-a-.055*line)/.47))
 place(word,0,11*(1-u)-6*z)
 alpha(word,u)
 })
 })
 if(mode==='story'&&n!==-1)announce(n)
 place(heads,copyX,top)
}
const files=all('.file'), leaves=files.map(el=>[...el.querySelectorAll('.leaf')]),calendar=files.map(el=>el.querySelector('.calendar'))
const first=$('#first-detail'),second=$('#second-detail'),digits=all('.digits span'),badges=all('#response>span'),clear=$('.cleared')
let reminders=3,needs=0
function counts(t){
 if(window.cutReview){
   for(const [name,at] of [['files',film.clear],['hub',hubCountAt]]){
     const u=out(clamp((t-at)/.185))
     const pair=$('[data-figure="'+name+'"]').children
     for(let i=0;i<2;i++){
        const q=i?1-u:u;alpha(pair[i],1-q);blur(pair[i],q*2.4)
        style(pair[i],'translate','0 '+fixed((i?1:-1)*3.5*q)+'px')
     }
   }
   return
 }
 const r=t>=film.clear?2:3,h=t>=hubCountAt?1:0
 if(r!==reminders){reminders=r;setCount.files(r)}
 if(h!==needs){needs=h;setCount.hub(h)}
}
function date(i,num,warm){
 calendar[i].classList.toggle('late-day',warm)
 leaves[i].forEach((el,j)=>{
 const v=num-j,f=Math.abs(v)
 if(f>=1){alpha(el,0);return}
 alpha(el,1-smooth(f,.23,.76));place(el,0,-v*15,1-.084*f,0,v*86)
 blur(el,1.05*sin(f*pi))
 })
}
function card(i,settings){
 const [x,y,s,r,h,a,rx,ry,soft]=settings,el=files[i]
 alpha(el,a);if(a<.001)return
 place(el,bodyX+x,y,s,r,rx,ry)
 style(el,'height',fixed(h)+'px');blur(el,soft)
}

const chase=$('#schedule'),due=$('#deadline'),mail=$('.mail-icon'),response=$('#response')
const turns=[16.06,16.81,film.late]
const press=(t,at)=>quiet?0:smooth(t,at-.038,at+.071)*(1-smooth(t,at+.071,at+.213))
const hubBadge=$('#hub .badge')
const hubSeam=18.96,hubCountAt=19.02
const hubProgress=t=>flow(clamp((t-18.35)/1.14))
const addressY=t=>mix(legalY,hubY+55,hubProgress(t))
const overdueRise=t=>flow(clamp((t-18.46)/(hubSeam-18.46)))
const roll=(t,at)=>flow(clamp((t-at+.195)/.39))
const daysElapsed=t=>turns.reduce((n,at)=>n+roll(t,at),0)
function responseBadge(t,fold){
 const wait=smooth(t,15.96,16.43)+smooth(t,17.48,17.88)
 const j=wait>=1?1:0,frac=wait-j
 const widths=[88,132,99],bg=['--mint','--cream','--blush'],fc=['--green','--amber','--red']
 const colour=palette=>'color-mix(in srgb,var('+palette[j]+') '+fixed(100*(1-frac))+'%,var('+palette[j+1]+'))'
 const rise=overdueRise(t)
 // Carry the existing deadline to the address. The date leaves a space
 // for the Hub badge. The action takes the vacated row.
 const width=mix(mix(widths[j],widths[j+1],frac),badgeWidth,rise)
 style(response,'width',fixed(width)+'px')
 place(response,rise,-76.8*rise+14*fold)
 style(response,'backgroundColor',colour(bg));style(response,'color',colour(fc))
 const icon=badges[2].querySelector('svg')
 alpha(icon,1-smooth(rise,.22,.82))
 style(icon,'width',fixed(15*(1-rise))+'px')
 style(badges[2],'gap',fixed(5*(1-rise))+'px')
 badges.forEach((b,i)=>{
   const v=wait-i
   alpha(b,1-smooth(Math.abs(v),.09,.78));place(b,0,-v*11,1-.025*Math.abs(v))
 })
 checkmark(badges[0],t,15.26,.28)
}
function sales(t){
 const focus=flow(clamp((t-2.12)/.85)),send=flow(clamp((t-4.9)/.78))
 const back=smooth(t,12.44,13.23),done=flow(clamp((t-13.78)/.69)),lift=flow(clamp((t-14.8)/.86))
 const shelf=$('#list-label'),label=smooth(t,12.62,13.14)*(1-smooth(t,14.81,15.18))
 alpha(shelf,label);place(shelf,bodyX,fileY-40+31*done+8*(1-label))
 alpha(clear,smooth(t,12.96,13.03))
 clear.style.setProperty('--reveal',fixed(smooth(t,12.98,13.18)))
 alpha(calendar[0],1-back)
 alpha(calendar[1],1-smooth(t,18.31,18.59))
 place(calendar[1],0,-7*smooth(t,18.31,18.59))
 const detailOut=1-smooth(t,2.25,2.71)
 alpha(files[2].querySelector('.address'),Math.max(detailOut,smooth(t,13.07,13.323)*(1-smooth(t,14.91,15.26))))
 alpha(files[1].querySelector('.address'),Math.max(detailOut,smooth(t,12.95,13.201)))
 alpha(files[0].querySelector('.address'),(1-smooth(t,4.98,5.26))+smooth(t,12.988,13.064))
 date(0,smooth(t,2.89,3.3),false)
 date(1,1+daysElapsed(t),t>=film.late);date(2,4,false)
 alpha(first,smooth(focus,.48,.97)*(1-smooth(t,5.01,5.29)))
 place(first,0,-12*(1-focus)-6*send)
 const fold=smooth(t,18.39,hubSeam)
 alpha(second,smooth(lift,.48,.98))
 place(second,0,-12*(1-lift)-14*fold)
 style(second,'borderTopColor',fold?'color-mix(in srgb,var(--line) '+fixed(100*(1-fold))+'%,transparent)':'')
 alpha(second.querySelector('small'),1-smooth(t,18.56,18.86))
 const load=press(t,film.mail)
 const release=quiet?0:bump(t,film.mail+.24,.09)
 place(chase,3.1*load-release,0,1-.016*load)
 place(mail,1.6*load,0,1-.09*load+.05*release)
 ribbon(chase,smooth(t,4.67,5.22))
 digits.forEach((el,i)=>{
   const v=i<3?0:roll(t,4.08+.065*(4-i))
   for(let j=0;j<2;j++){
     const e=el.children[j]
     alpha(e,1-Math.abs(v-j));place(e,0,(j-v)*22);blur(e,.9*sin(pi*v))
   }
 })
 responseBadge(t,fold)
 const late=smooth(t,17.42,17.89)
 due.style.setProperty('color','color-mix(in srgb, var(--red) '+fixed(late*100)+'%, var(--fg))')
 alpha(due,1-smooth(t,18.29,18.62))
 place(due,0,-12*fold)
 // The other two sheets recede behind the first one. They return beneath
 // the same property as soon as the buyer confirms.
 for(let i=0;i<3;i++){
   const a=clamp((t-.105*i-.025)/.79),fly=out(a)
   let v=[(1-fly)*[16,-10,9][i],fileY+i*92+(1-fly)*53,.964+.036*fly,(1-fly)*[2,-1.6,1][i],81,smooth(a,0,.53),7*(1-fly),0,2*(1-fly)]
   v=blend(v,i===0?[0,dueY,1,0,224,1,0,0,0]:[0,dueY+145+i*8,1-.044*i,0,81,.82,0,0,.35*i],focus)
   v=blend(v,i===0?[0,paperY,1,0,293,0,0,0,0]:[0,paperY+192,.89,0,81,0,0,0,0],send)
   if(t>12.2){
     const s=i===0?flow(clamp((t-12.48)/.61)):smooth(t,12.56+.048*i,13.21+.047*i)
     v=blend(i===0?[0,buyerY,1,0,294,0,0,0,0]:[0,buyerY+146,.86,0,82,0,0,0,1.5],
       [0,fileY+i*92,1,0,81,1,0,0,0],s)
     if(i===0)v=blend(v,[0,fileY-20,.959,0,68,0,0,0,1.2],done)
     else{
       v[5]*=smooth(t,12.67+.068*i,12.952+.103*i)
       v[1]-=62*done
       v=blend(v,i===1?[0,addressY(t),1,0,224,1,0,0,0]:[0,legalY+151,.95,0,81,.69,0,0,.45],lift)
       if(i===1){
         v[4]=mix(v[4],141,fold)
         if(t>=hubSeam)v[5]=0
       }else v[5]*=1-fold
     }
   }
   stack(files[i],4-i);card(i,v)
 }
}

// Type into fixed word slots. The caret follows the last revealed character without reflowing the lines.
function script(host,text,duration,seed){
 const pieces=text.split(/(\s+)/)
 const chunks=[],cursor=document.createElement('span')
 let marks=[0],at=0
 for(const part of pieces){
 const node=document.createElement('span')
 node.textContent=part
 let start=at
 for(let k=0;k<part.length;k++){
 let n=part[k],dt=1+.39*sin(at*8.2+seed)+.29*cos(at*1.31)
 if(',.?'.includes(n))dt+=3
 if(n==='\n')dt+=4
 marks.push(marks[at++]+dt)
 }
 host.append(node);chunks.push({node,start,end:at})
 }
 cursor.className='cursor';host.append(cursor)
 let prev=-1
 return (time)=>{
 let v=clamp(time/duration)*marks[at],p=marks.findIndex(k=>k>=v)
 if(p<0)p=at
 if(prev!==p){
 for(let {node,start,end} of chunks){
 const n=Math.min(end,Math.max(start,p))
 node.textContent=text.slice(start,n)
 if(n!==end){
 const more=document.createElement('span')
 more.style.visibility='hidden';more.textContent=text.slice(n,end)
 if(start<=p&&end>p)node.append(cursor)
 node.append(more)
 }else if(n===at)node.append(cursor)
 }
 prev=p
 }
 alpha(cursor,time>=-.05&&time<duration+.06&&cos(13*time)>-.66?1:0)
 }
}
let subject,message
function prepareLetter(){
 const source=$('#message'),heading=$('#subject')
 if(source._sentence===source.dataset.line)return
 source._sentence=source.dataset.line
 heading.replaceChildren();source.replaceChildren()
 subject=script(heading,heading.dataset.line,.58,2)
 message=script(source,source.dataset.line,1.62,1)
}
prepareLetter()
const paper=$('#letter'),underline=$('.task-ink path'),item=$('.task-ink'),signoff=$('#signoff span'),sent=$('#sent')
const portal=$('#portal'),profile=$('#profile'),portrait=$('.portal-image img')
stack(paper,5);stack(portal,6)
for(const el of all('#lower,#flap,#fold'))alpha(el,0)
style(item,'transformOrigin','0 50%')
// The underlined request in the email becomes the buyer's task heading.
// The two lines share the same baseline at the moment of transfer.
const handoffEdge=t=>flow(clamp((t-9.12)/.76))
const transfer=9.59
function email(t){
 const open=flow(clamp((t-4.9)/.78)),lift=flow(clamp((t-9.04)/.54))
 alpha(paper,t>=transfer?0:smooth(t,5.04,5.43))
 if(t>4.9&&t<transfer){
   place(paper,bodyX,mix(dueY,paperY,open))
   const crop=69*(1-open)
   style(paper,'clipPath',crop?'inset(0 0 '+fixed(crop)+'px 0 round 23px)':'none')
   const leave=smooth(t,8.97,9.29)
   const brand=out(clamp((t-5.27)/.39))
   alpha($('.sender'),brand*(1-leave));place($('.sender'),0,9*(1-brand)-8*leave)
   const rec=smooth(t,5.45,5.71)
   alpha($('.recipient'),rec*(1-leave));place($('.recipient'),5*(1-rec),-8*leave)
   for(const el of [$('#subject'),$('#message')]){
     alpha(el,1-leave);place(el,0,-12*leave)
   }
   subject(t-5.72);message(t-6.33)
   const inscribe=out(clamp((t-7.88)/.44))
   const size=1+lift*4/14
   alpha(item,inscribe);place(item,-10*lift*size,6*(1-inscribe)-107.75*lift,size)
   alpha(item.querySelector('i'),1-lift)
   underline.style.strokeDashoffset=1-flow(clamp((t-8.04)/.54))-lift
   const c=out(clamp((t-8.13)/.41))
   alpha(signoff,c*(1-smooth(t,9.22,9.55)));place(signoff,0,9*(1-c))
 }
 const note=smooth(t,8.63,8.91)*(1-smooth(t,10.09,10.46))
 alpha(sent,note);place(sent,bodyX,paperY-31+6*(1-note))
 checkmark(sent,t,8.72,.33)
}

const relay=$('#relay'),touch=$('#touch'),confirm=$('#confirm'),success=$('#success'),answer=$('#success span:last-child')
function buyer(t){
 const enter=handoffEdge(t),leave=flow(clamp((t-film.confirmed)/.61))
 const opacity=t<=9.16?0:1-smooth(t,13.06,13.228)
 alpha(portal,opacity)
 // Carry the same pen mark to its row as the portal folds back into the list.
 const carried=quiet?0:smooth(t,12.433,12.489)*(1-smooth(t,13.154,13.228))
 alpha(relay,carried)
 if(carried>0){
   const u=clamp((t-12.434)/.589),v=ease(u),arch=sin(v*pi)
   const start=-((answer.offsetWidth+9)*.5)
   place(relay,bodyX+mix(start,131,v),mix(buyerY+252,fileY+40.5,v)+arch*21+1.18*bump(t,13.086,.09),.917+.078*bump(t,13.086,.09)+.164*arch,arch*-11)
 }
 if(!opacity)return
 place(portal,bodyX,mix(buyerY,fileY,leave))
 const photo=flow(clamp((t-9.16)/.42))
 style(portal,'clipPath',t>=transfer?'none':'inset(0 0 '+fixed(294-112*photo)+'px 0)')
 alpha($('#home-name'),smooth(t,9.46,9.65))
 style(portal,'height',fixed(294-213*leave)+'px')
 const windowBox=$('.portal-image')
 const crop=flow(clamp((t-12.477)/.515))
 windowBox.style.width=fixed(338-285*crop)+'px'
 windowBox.style.height=fixed(112-59*crop)+'px'
 place(windowBox,16*crop,14*crop)
 windowBox.style.borderRadius=fixed(12*crop)+'px'
 // Carry the address with the shrinking picture. Keep the letters white on
 // the house and ink on the paper as the vertical photo edge passes under them.
 const name=$('#home-name'),job=$('#portal-job')
 const shrink=crop,scaleName=1-.125*shrink
 const boundary=338-269*crop-21-60*shrink
 windowBox.style.setProperty('--bottom',fixed(.86*smooth(boundary,-4,57)))
 place(name,60*shrink,-54*shrink,scaleName)
 name.style.setProperty('--edge',fixed(boundary/scaleName)+'px')
 const details=smooth(t,12.812,13.01)
 alpha(job,details);place(job,0,4*(1-details))
 alpha(profile,smooth(t,9.59,9.84)*(1-smooth(t,12.48,12.72)))
 alpha($('.confirm-wrap'),1-smooth(t,12.51,12.79))
 place(portrait,0,0,1.085-.085*out(clamp((t-9.06)/3.37)))
 place(profile,0,4*(1-enter),.94+.06*enter)
 alpha($('.echo'),0)
 const copy=1-smooth(t,12.532,12.746)
 alpha($('.confirm-copy'),copy);place($('.confirm-copy'),0,-32*leave)
 const question=out(clamp((t-transfer)/.38))
 alpha($('.confirm-copy p'),question);place($('.confirm-copy p'),0,6*(1-question))
 // Stay fully readable through the press. The ink changes in the same
 // surface and the paper springs back, without closing to a blank centre.
 const hit=bump(t,film.press,.100),returning=bump(t,11.14,.098)
 const ready=out(clamp((t-9.56)/.36))
 const switched=flow(clamp((t-10.992)/.354))
 const k=1-.033*hit+.008*returning
 const entering=10*(1-ready)
 const tapPoint=smooth(t,10.745,10.95)*(1-smooth(t,10.984,11.181))
 const wave=out(clamp((t-10.893)/.732))
 // Roll the two opaque faces in one mask. Never dissolve one label over the other.
 const face=$('.confirm-wrap')
 place(face,0,entering+1.2*hit,k)
 face.style.setProperty('--cast-alpha',fixed((1-switched)*ready))
 alpha(confirm,switched===1?0:ready)
 place($('#confirm span'),0,-26*switched,1-.025*hit)
 success.style.clipPath=switched<1?'inset('+fixed(100*(1-switched))+'% 0 0 0)':'none'
 alpha($('#confirm i'),(1-smooth(t,10.96,11.29))*smooth(t,10.88,10.96))
 place($('#confirm i'),0,0,.07+wave*1.57)
 alpha(touch,tapPoint*.86)
 place(touch,2*(1-tapPoint),2+4*(1-tapPoint),1-.4*hit)
 alpha(success,switched>0?1:0)
 place(answer,0,26*(1-switched))
 checkmark(success,t,11.144,.406,26*(1-switched))
 alpha(success.querySelector('.proof'),1-smooth(t,12.433,12.514))
}

function finish(t){
 // Exchange identical photo and address rows at their shared position.
 // The header opens upwards and the button occupies the old status slot.
 alpha(hub,t>=hubSeam?1:0)
 const header=flow(clamp((t-hubSeam)/.57))
 place(hub,bodyX,addressY(t)-55*header)
 style($('.hubTitle'),'marginTop',fixed(-55*(1-header))+'px')
 const title=smooth(t,19.21,19.47)
 alpha($('.hubTitle'),title);place($('.hubTitle'),0,6*(1-title))
 const entered=out(clamp((t-hubSeam)/.39))
 const receipt=$('#hub .person small')
 alpha(receipt,entered);place(receipt,0,4*(1-entered))
 const task=$('.actionRow .task')
 if(task){
   const offer=flow(clamp((t-18.99)/.48))
   alpha(task,offer)
   place(task,0,8*(1-offer),.956+.044*offer)
 }
 interactive(hub,t>19.6)
 const final=out(clamp((t-film.call)/.68))
 alpha(close,final);place(close,copyX,(wide?H*.399:top)+10*(1-final))
 const under=out(clamp((t-20.97)/.67))
 alpha($('#close p'),under);place($('#close p'),0,7*(1-under))
 const repeat=out(clamp((t-21.32)/.64))
 alpha(handover,repeat);place(handover,copyX,(wide?H*.4+127:hubY+220)+(1-repeat)*10)
 interactive(handover,t>=21.56)
 hub.classList.toggle('companion',t>=21.37)
 if(final>.5)announce(7)
}

function intro(t){
 const v=1-smooth(t,0,.43)
 alpha(welcome,v)
 place(welcome,copyX,opening+(1-v)*28)
 interactive(welcome,mode==='idle')
 const children=welcome.children
 for(let i=0;i<3;i++){
 const k=quiet?1:out(clamp((age-.055-.092*i)/.79))
 alpha(children[i],k);place(children[i],0,(1-k)*19);blur(children[i],(1-k)*5)
 }
}


// One contact sets the chase in motion. During replies and escalation the
// glass gives the card space, leaving the decision with the agent.
let keys=[],badgeWidth=68
function direct(){
 badgeWidth=hubBadge.offsetWidth||68
 const head=wide?8:top+74
 const mid=(y,q=.5)=>mix(head,y,q)
 const fit=(y,max)=>Math.max(72,Math.min(max,(y-head)*.88))
 const start=wide?424:Math.min(363,opening*1.15)
 const rest=fit(fileY,243),home=mid(fileY,.49)
 const compose=fit(paperY-12,194),reading=fit(paperY-41,148)
 const penY=mid(paperY-12),readY=mid(paperY-41,.49)
 const reset=fit(fileY-38,170),resetY=mid(fileY-38,.485)
 const dueSize=fit(legalY,169),dueRest=mid(legalY,.465)
 const exit=fit(hubY,127),last=fit(hubY,221)
 // Scale the travel to the free space above the message. On very short
 // screens keep the lower edge clear of the sent receipt.
 const space=clamp((paperY-41-head)/160)
 const dip=10*space,reach=13+8*space
 const away=mid(hubY,.43)
 keys=[
   [0,0,startY,start,0],
   [1.17,0,home,rest,0],
   [2.08,0,home,rest,0],
   [2.97,-38,mid(dueY,.52),rest*.82,-4],
   [3.67,-82,mid(dueY,.62),rest*.69,-7],
   [4.04,-143,dueY-34,107,-14],
   [4.32,-159,dueY+54,77,-7],
   [4.56,-160,dueY+143,72,7],
   [film.mail,-151,dueY+178,72,0],
   [4.80,-148,dueY+178,72,0],
   [5.04,-159,mix(dueY,paperY,.16)+81,77,7],
   [5.36,-122,paperY-21,104,11],
   // Follow the line of writing in one slow stroke. Lift as it is sent.
   [5.86,-reach,penY+3,compose*.98,2],
   [6.29,-.83*reach,penY,compose,1],
   [7.98,.34*reach,penY+.6*dip,compose,-4],
   [8.93,.48*reach,readY,reading,-1],
   // Wait for the buyer. Give slightly under the press, then open out.
   [10.18,.71*reach,readY,reading,-2],
   [film.press,.71*reach,readY,reading,-2],
   [film.press+.27,.45*reach,readY+dip,.96*reading,2],
   [12.02,-4,readY-.24*dip,reading,0],
   [film.confirmed,-4,readY-.24*dip,reading,0],
   [13.22,.68*reach,resetY,reset,-3],
   [14.62,0,resetY,reset,0],
   // The deadline sits on the right. Leave the action to the agent.
   [15.66,-3,dueRest,dueSize,0],
   [film.late-.13,.35*reach,dueRest+.23*dip,dueSize,-1],
   [film.late+.39,reach,dueRest+dip,dueSize*.975,-5],
   [film.hub,reach,dueRest+dip,dueSize*.975,-5],
   [19.63,0,away,exit,0],
   [20.45,0,away,exit,0],
   [21.91,0,endY,last,0],
   [film.end,0,endY,last,0]
 ]
 if(quiet)keys=[[0,0,startY,start,0],[1.78,0,home,rest,0],[4.45,0,home,rest,0],
   [8.94,0,readY,reading,0],[10.46,0,readY,reading,0],[12.02,0,readY,reading,0],
   [13.59,0,resetY,reset,0],[14.61,0,resetY,reset,0],[17.20,0,dueRest,dueSize,0],
   [18.13,0,dueRest,dueSize,0],[20.12,0,mid(hubY,.43),exit,0],[film.end,0,endY,last,0]]
}
function track(t){return path(t,keys)}
const trail=$('#comet'),glow=$('#glow')
alpha(trail,0)

// Contact is a force, not a change of origin. Only relative movement contributes to rotation.
const c={turn:0,pitch:0,x:0,y:0,h:0,sx:0,sy:0,sh:0,pulse:0}
let down=false,tx=0,ty=0,px=0,py=0,dx=0,dy=0,prev=0,releaseTime=8
function position(e){
 const r=orb.getBoundingClientRect()
 c.x=2*(e.clientX-r.left)/r.width-1;c.y=1-2*(e.clientY-r.top)/r.height
}
orb.onpointerdown=e=>{
 if(!e.isPrimary||mode==='story'||!glass)return
 orb.setPointerCapture(e.pointerId);position(e);dx=dy=0;px=e.clientX;py=e.clientY;prev=e.timeStamp
 if(c.h<.01){c.sx=c.x;c.sy=c.y}
 down=true;wake()
}
orb.onpointermove=e=>{
 if(!down||!e.isPrimary)return;position(e)
 const k=5.9/(340*scale),a=(e.clientX-px)*k,b=(py-e.clientY)*k,d=Math.max(.008,(e.timeStamp-prev)*.001)
 tx+=a;ty+=b;dx=.6*dx+.4*Math.max(-10,Math.min(10,a/d));dy=.6*dy+.4*Math.max(-10,Math.min(10,b/d))
 px=e.clientX;py=e.clientY;prev=e.timeStamp
}
orb.onpointercancel=orb.onpointerup=orb.onlostpointercapture=e=>{
 if(!down||!e.isPrimary)return
 down=false;releaseTime=0;const v=Math.exp(-Math.max(0,e.timeStamp-prev-16)*.025)
 dx*=v;dy*=v;wake()
}
function pressure(dt){
 const f=k=>1-Math.exp(-k*dt)
 releaseTime+=dt
 if(mode==='story'){
 tx=(tx+Math.round(-tx/(pi*2))*pi*2)*(1-f(6))
 ty=(ty+Math.round(-ty/(pi*2))*pi*2)*(1-f(6))
 c.turn+=Math.round((tx-c.turn)/(pi*2))*pi*2
 c.pitch+=Math.round((ty-c.pitch)/(pi*2))*pi*2
 }else if(!down){
 tx+=dx*f(5)/5;ty+=dy*f(5)/5;dx*=1-f(5);dy*=1-f(5)
 }
 c.turn+=(tx-c.turn)*f(18);c.pitch+=(ty-c.pitch)*f(18)
 c.h+=((down?1:0)-c.h)*f(down?5:6)
 c.sh+=(c.h-c.sh)*f(9);c.sx+=(c.x-c.sx)*f(9);c.sy+=(c.y-c.sy)*f(9)
 c.pulse=quiet?0:sin(Math.min(1,releaseTime*4)*1.57)*Math.exp(-releaseTime*3.4)
}
let glass=null,cloth=null
function fallback(){
 spare.hidden=true
 if(!cloth){
   const canvas=document.createElement('canvas')
   orb.appendChild(canvas)
   cloth=window.makeWelcomeCloth(canvas)
 }
 cloth.canvas.hidden=false
}
function startGlass(){
 try {glass=window.makeCurrent(cv)}catch(e){console.warn(e);glass=null}
 cv.hidden=!glass
 if(!glass)fallback()
 else if(cloth)cloth.canvas.hidden=true
}
cv.addEventListener('webglcontextlost',ev=>{ev.preventDefault();glass=null;cv.hidden=true;fallback();wake();window.cutReview?.repaint?.()})
cv.addEventListener('webglcontextrestored',()=>{startGlass();wake();window.cutReview?.repaint?.()})
function sculpture(t,dt){
 let [x,y,w,tilt]=track(t)
 const nod=quiet?0:bump(ackTime,.25,.152)-.41*bump(ackTime,.478,.133)
 y+=7*nod;tilt-=4*nod;w*=1-.045*nod
 const lift=quiet?1:out(clamp(age/1.04))
 place(orb,bodyX+x,y+(1-lift)*18,w/356*(.76+.24*lift),tilt)
 alpha(orb,lift)
 interactive(orb,mode!=='story'&&!!glass)
 const contact=quiet?0:smooth(t,3.82,4.13)*(1-smooth(t,5.36,5.74))
 stack(orb,contact>0?10:1)
 const sun=$('#ambient'),shadow=$('#floor')
 const gather=.68*smooth(t,2.3,4.24)*(1-smooth(t,4.85,5.96))
 const work=.28*smooth(t,5.36,5.96)*(1-smooth(t,6.82,8.46))
 const wind=-.22*bump(t,3.84,.39)+.27*bump(t,5.16,.34)
 const typing=.19*smooth(t,5.72,6.24)*(1-smooth(t,7.84,8.44))
 const resolved=.65*smooth(t,11.3,11.94)*(1-smooth(t,13.74,14.78))+.86*bump(ackTime,.47,.376)

 // Pressure points into the target before impact and relaxes as it yields.
 // Only a stationary reflection remains at the point of contact.
 const hit=!quiet&&Math.abs(t-film.mail)<.285
 let direction=0,lean=0,recoil=0,load=0,stop=0,contactWeight=0
 if(hit){
   const at=film.mail,hx=-135,hy=dueY+178,nx=1,ny=0
   direction=Math.atan2(-ny,nx)+tilt*pi/180
   load=press(t,at)
   lean=.37*bump(t,at-.052,.092)
   recoil=.67*bump(t,at+.105,.075)
   // Distance to the target plane in the renderer's -1..1 coordinates.
   // Apply the inverse of the canvas compression before passing it on.
   const gap=(hx-x)*nx+(hy-y)*ny
   stop=2*(gap+2+3*load)/(w*(1-.15*load))
   contactWeight=smooth(t,at-.138,at-.034)*(1-smooth(t,at+.068,at+.193))
   place(glow,bodyX+hx,hy,.4+.42*load)
 }else if(!quiet&&t>5.9&&t<19.58){
   // Draw just the leading folds towards the work. The mass catches up
   // on the path above. Only the original contact can press the card.
   const stroke=smooth(t,5.94,7.7)*(1-smooth(t,7.92,8.72))
   const reply=smooth(t,film.press,film.press+.20)*(1-smooth(t,film.press+.23,film.press+.77))
   const tick=smooth(t,film.confirmed,film.confirmed+.44)*(1-smooth(t,13.02,13.61))
   const due=smooth(t,film.late,film.late+.33)*(1-smooth(t,film.hub,19.36))
   direction=tilt*pi/180-pi/2+.84*stroke+.94*tick+.67*due
   lean=.19*stroke+.29*reply+.21*tick+.28*due
   recoil=.13*bump(t,film.press+.48,.2)+.09*bump(t,film.hub+.51,.32)
 }
 alpha(glow,.28*load)
 const stretch=1-.15*load,spread=1+.12*load
 const surface=glass?cv:cloth.canvas
 style(surface,'transform',load>0?'rotate('+fixed(-direction)+'rad) scale('+fixed(stretch)+','+fixed(spread)+') rotate('+fixed(direction)+'rad)':'none')
 const data={t:phase,day:dayTheme(),gather,work,alert:0,letter:0,clock:0,wind,angle:wind*1.12,
   funnel:smooth(t,1.6,4.3),rise:0,hands:0,flight:0,stop,contactWeight,
   reach:[cos(direction),sin(direction),lean,recoil],response:[typing,0,resolved,0]}
 stack(shadow,contact>0?8:0)
 place(shadow,bodyX+x,y+w*(.395-.14*contact),w/360)
 alpha(shadow,lift*(.53-.36*contact))
 place(sun,bodyX+x,y,w/285)
 alpha(sun,lift*.76)
 sun.style.setProperty('--ray',resolved>.01?'rgba(91,240,186,'+fixed(.34*resolved)+')':'')
 const nearCard=smooth(t,1.94,2.73)*(1-smooth(t,4.13,4.86))
 files[0].style.setProperty('--br',fixed(.48*nearCard))
 files[0].style.setProperty('--x',fixed(50+.30*x)+'%')
 const spill=$('#spill')
 place(spill,bodyX+x,y+w*.24,w/260,tilt)
 alpha(spill,.36*nearCard)
 pressure(dt)
 lastShape=data
 if(glass)glass.draw(data,c)
 else cloth.draw(data)
}

let ackTime=10
const review=$('#review'),cancel=$('#cancel'),sendButton=$('#send'),bar=$('#ack')
let closing=false,usingKeys=false
document.addEventListener("keydown",()=>{usingKeys=true;review.classList.add("kbd")})
document.addEventListener("pointerdown",()=>{usingKeys=false;review.classList.remove("kbd")},{passive:true})
window.reviewChase=()=>{
 if(review.open||closing)return
 review.showModal()
 cancel.focus({preventScroll:true})
 if(!quiet)review.animate([{opacity:.14,transform:'translateY(26px) scale(.988)'},{opacity:1,transform:'none'}],{duration:290,easing:'cubic-bezier(.2,.86,.24,1)'})
}
function receipt(seconds){
 let t=quiet?1:seconds
 checkmark(bar,t,.075,.409)
 const rec=$('.receipt')
 if(rec)checkmark(rec,t,0,.498)
}
function closeReview(sent){
 if(closing||!review.open)return
 closing=true
 const finish=()=>{
 review.close()
 closing=false
 if(sent){
 window.sentDemo()
 window.acknowledge(true)
 requestAnimationFrame(()=>{if(usingKeys&&mode==='end')choose.focus({preventScroll:true})})
 }
 }
 if(quiet)return finish()
 review.animate([{opacity:1,transform:'none'},{opacity:0,transform:'translateY(17px) scale(.99)'}],{duration:177,easing:'ease-in'}).finished.then(finish,finish)
}
sendButton.onclick=()=>closeReview(true)
cancel.onclick=()=>closeReview(false)
review.addEventListener('cancel',e=>{e.preventDefault();closeReview(false)})
review.onclick=e=>{if(e.target===review)closeReview(false)}
window.acknowledge=on=>{
 bar.getAnimations().forEach(a=>a.cancel())
 ackTime=on?0:10
 if(on){
 const animation=quiet?[{opacity:1},{opacity:1}]:[
 {opacity:0,transform:'translateY(9px) scale(.88)',filter:'blur(4px)'},
 {opacity:1,transform:'translateY(-1px) scale(1.018)',filter:'none',offset:.12},
 {opacity:1,transform:'none',filter:'none',offset:.19},
 {opacity:1,transform:'none',filter:'none',offset:.84},
 {opacity:0,filter:'blur(3px)',transform:'translateY(-6px) scale(.97)'}]
 bar.animate(animation,{duration:2080,easing:'linear'})
 }
 wake()
}
const endTime=film.end,choiceTime=film.choice
// A slow current at reading distance. A single, quicker movement carries
// the glass into the scheduled chase, then releases it above the message.
const tempo=t=>.54*t+.075*sin(1.32*t)+1.30*smooth(t,2.4,4.84)+.75*smooth(t,4.84,5.98)
 -.56*smooth(t,6.2,9.0)-.68*smooth(t,9.62,12.2)+.38*smooth(t,12.2,13.47)
 -.72*smooth(t,15.08,18.56)+.35*smooth(t,20.65,22.45)
let lost=0,frames=0,slow=0

// Stay in the same room and keep the same glass, including its phase and inertia.
// Position it at a real point on the next view, in the stage's local co-ordinates.
let dock=null,journey=null,basis=null,feedback=null,stamp=0,waking=false
let breath=0,warm=0,sparkle=0,gathering=0,impulse=0,angleOfPull=-pi*.56
let lastShape=null
let carried=[]
window.takeLight=(n)=>{carried=Array.from({length:n},(_,i)=>elapsed+.321+i*.019)}
const holder=$('#trust')
function anchor(){
 if(mode!=='trust')return
 const dest=holder.querySelector('[data-here]')
 if(!dest)return
 const rect=dest.getBoundingClientRect(),view=world.getBoundingClientRect()
 dock=[(rect.left+rect.width*.5-view.left)/scale-176,(rect.top+rect.height*.5-view.top)/scale,rect.width/scale]
 wake()
}
function signal(kind,amount=0,where){
 if(mode!=='trust')return
 const hit=where?.getBoundingClientRect?.()
 const live=orb.getBoundingClientRect()
 const bearing=hit?Math.atan2(live.y+live.height/2-hit.y-hit.height/2,hit.x+hit.width/2-live.x-live.width/2):(-pi*.56)
 // Keep the response continuous even if several switches change mid-gesture.
 feedback={kind,amount,start:elapsed,bearing}
 sparkle=!quiet&&(kind==='sent'||kind==='ok')?1:0
 waking=true
 wake()
}
function relocate(kind){
 if(mode!=='trust')return
 const [x,y,w]=track(moment)
 const from=basis||[bodyX+x,y,w,0]
 if(kind==='return'&&journey?.kind==='return'){anchor();return}
 const duration=kind==='arrival'?.715:kind==='saved'?.72:kind==='review'?.505:kind==='return'?.435:.53
 journey={from,start:elapsed,duration,kind}
 waking=true
 anchor()
}
window.glassNote=signal
window.glassDock=relocate
window.glassAlign=anchor
window.glassReturn=el=>{
 if(!el||!basis)return
 const rect=el.getBoundingClientRect(),view=world.getBoundingClientRect()
 journey={from:basis,start:elapsed,duration:.413,kind:'return'};waking=true
 dock=[(rect.left+rect.width*.5-view.left)/scale-176,(rect.top+rect.height*.5-view.top)/scale,rect.width/scale]
 wake()
}
function trustSculpture(dt){
 style(glass?cv:cloth.canvas,'transform','none')
 stack($('#floor'),0)
 if(!journey||!dock)return
 const {from,start,duration,kind}=journey
 const u=quiet?1:clamp((elapsed-start)/duration),moving=u<1,landing=kind==='arrival',release=kind==='saved'
 const [a,b,l]=from,[d,e,n]=dock
 const r=1-(1-u)**3*(1+2.92*u),travel=sin(pi*r),cycle=sin(pi*u)
 const unfold=kind==='review',back=kind==='return'
 const dist=Math.min(Math.hypot(a-d,b-e),186)
 // On the way in, keep the mass to the outer shoulder, clear of the card's copy.
 // A preview bows back towards the tapped row before it settles in the header.
 const dir=landing?(d>a?1:-1):release?1:back?1:-1
 const arc=dir*dist*(landing?.21:unfold||back?.115:.153)
 const f=quiet?30:elapsed-(feedback?.start??-12),what=feedback?.kind
 const on=what==='add'||what==='all',off=what==='remove'||what==='none'
 const pending=what==='post'||what==='save'
 const beat=(a,b)=>bump(f,a,b)
 const easeTo=(value,goal,rate)=>quiet?0:mix(value,goal,1-Math.exp(-Math.min(dt,.05)*rate))
 // A pending test draws an inner fold and stays suspended for the entire request.
 // A receipt is the only thing that can release the green light.
 const hold=pending&&!quiet
 breath=easeTo(breath,hold?1:0,hold?7.4:9)
 const sustain=breath*(.88-.12*cos(4.7*elapsed))
 const glowWave=on?.9*beat(.20,.153):0
 warm=easeTo(warm,glowWave,21)
 const osc=on?.126*beat(.184,.106)-.027*beat(.407,.126):off?-.116*beat(.174,.127)+.019*beat(.405,.112):0
 impulse=easeTo(impulse,osc,26)
 gathering=easeTo(gathering,off?.28*beat(.21,.134):0,17)
 const ripples=quiet?0:carried.reduce((w,t)=>w+bump(elapsed-t,.024,.048),0)
 const resonant=quiet?0:Math.min(1,(sparkle*beat(.3,.2))+.13*ripples)
 const gatherArc=release&&what==='ok'?.39*smooth(u,0,.32)*(1-smooth(u,.37,.9)):0
 const goal=feedback?.bearing??(-pi*.5)
 angleOfPull+=Math.atan2(sin(goal-angleOfPull),cos(goal-angleOfPull))*(1-Math.exp(-17*dt))
 const face=angleOfPull
 const band=landing?.089:release?.069:.042
 let x=mix(a,d,r)+arc*travel+cos(face)*(21*impulse+1.2*sustain)
 let y=mix(b,e,r)+((unfold||back)?.16:release?.135:-.08)*dist*travel-sin(face)*(18*impulse+1.9*sustain)
 const k=landing?smooth(u,0,.825):r
 let w=mix(l,n,k)*(1-band*cycle+.019*bump(u,.72,.1)*(1-u)*3+impulse-.068*sustain+.079*resonant+.022*ripples)
 let tilt=from[3]*(1-r)+travel*dir*(landing?14:9)+impulse*26
 const cut=window.inExchange?.tick(dt,quiet)
 if(cut){
   const weight=release?r:1
   x+=weight*cut.dx/scale;y+=weight*cut.dy/scale
   w+=weight*(cut.width/scale-n)
   tilt+=cut.twist||0
 }
 basis=[x,y,w,tilt]
 const resolved=Math.min(1,resonant+.29*gatherArc)
 const wind=dir*(landing?.25:.139)*travel+.67*impulse+.054*sustain*sin(f*3)
 const recoil=.31*bump(u,.76,.106)+.39*warm+.37*gathering+.28*resonant
 const pull=Math.atan2(b-e,d-a)
 const bearing=(travel>.021?pull:face)+tilt*pi/180
 const stretch=.35*travel+.31*warm+.105*sustain
 const data={t:phase,day:dayTheme(),gather:.193*cycle+gathering+gatherArc+.355*sustain+.042*ripples,work:0,letter:0,clock:0,alert:0,angle:wind*1.12,wind,funnel:1,rise:1,hands:6*pi,flight:0,reach:[cos(bearing),sin(bearing),stretch,recoil],response:[warm,.48*breath,resolved,sustain]}
 if(cut?.live){
   data.gather+=cut.draw
   data.work=.23*cut.energy
   data.wind+=.26*cut.energy
   data.angle+=.32*cut.energy
   if(cut.streak>.01)data.reach=[cos(cut.angle),sin(cut.angle),cut.streak,.35*cut.light]
   data.response[0]+=cut.light*.91
 }
 // Keep the glass continuous when the introduction is skipped.
 if(landing&&lastShape&&!quiet&&u<.64){
   const m=smooth(u,0,.64)
   data.stop=lastShape.stop
   data.contactWeight=lastShape.contactWeight*(1-m)
   for(const key of ['gather','work','letter','alert','clock','wind','angle','flight','funnel','rise'])data[key]=mix(lastShape[key],data[key],m)
   data.response=blend(lastShape.response,data.response,m)
   data.reach=blend(lastShape.reach,data.reach,m)
 }
 const shadow=$('#floor'),sun=$('#ambient')
 place(orb,x,y,w/356,tilt);alpha(orb,cut?.opacity??1)
 place(shadow,x,y+w*.376,w/369);alpha(shadow,(.49+.22*travel)*(cut?.shadow??1))
 place(sun,x,y,w/248);alpha(sun,.91)
 sun.style.setProperty('--ray',resolved>.01?'rgba(86,235,178,'+fixed(.5*resolved)+')':'')
 pressure(dt)
 if(glass)glass.draw(data,c)
 else cloth.draw(data)
 waking=cut?.live || moving || f<1 || breath>.01 || releaseTime<1
}
// Travel with the actual glass card. Dissolve its three rows inside its own
// clipping boundary before changing its aspect ratio. No duplicated live controls.
const outgoing=new Set()
function fadeFromFilm(el,keys,duration,hide=true,ease='cubic-bezier(.4,.01,.35,1)'){
 const item=el.animate(keys,{duration,easing:ease,fill:'both'})
 outgoing.add(item)
 item.onfinish=()=>{
  if(hide&&mode==='trust')alpha(el,0)
  item.cancel();outgoing.delete(item)
 }
}
function handCard(to){
 const view=world.getBoundingClientRect()
 const x=(to.left+to.width/2-view.left)/scale-176
 const y=(to.top-view.top)/scale
 const kx=to.width/(hub.offsetWidth*scale)
 const ky=to.height/(hub.offsetHeight*scale)
 const transform='translate3d('+x+'px,'+(y+35*(ky-1))+'px,0) scale('+kx+','+ky+')'
 const curve='cubic-bezier(.36,0,.13,1)'
 const home=hub.style.transform
 const radius=23/(scale*kx)+'px / '+23/(scale*ky)+'px'
 // Parent stays visible until the receiving surface is opaque.
 fadeFromFilm(hub,[
  {transform:home,opacity:1,offset:0},
  {transform:home,borderRadius:'23px',offset:.102,easing:curve},
  {transform,borderRadius:radius,offset:.71},
  {transform,borderRadius:radius,offset:1}
 ].map((f,i)=>({...f,opacity:i===3?0:1})),554,true,'linear')
 for(const row of hub.children) {
  const a=row.animate([{opacity:getComputedStyle(row).opacity,translate:'0 0'},{opacity:0,translate:'0 -5px'}],{duration:172,easing:'cubic-bezier(.37,.04,.47,1)',fill:'forwards'})
  outgoing.add(a)
 }
}
function enterTrust(quick=false){
 if(window.exitAfterFilm){window.exitAfterFilm();return}
 if(mode==='trust'||review.open)return
 const handoff=!quick&&!quiet&&(mode==='end'||moment>19.93)
 const [x,y,w,a]=track(moment)
 basis=[bodyX+x,y,w,a];down=false;dx=dy=0
 window.acknowledge(false)
 mode='trust'
 stage.inert=true
 if(stage.contains(document.activeElement))document.activeElement.blur()
 stage.setAttribute('aria-hidden','true')
 $('#narration').textContent=''
 const show=!quick&&!quiet
 for(const el of [hub,close,handover,heads,...all('#frames>*'),trail,glow,relay,$('#spill'),welcome]){
  if(el===hub&&handoff)continue
  if(show&&el.style.visibility!=='hidden'&&el.getBoundingClientRect().width){
   fadeFromFilm(el,[{opacity:getComputedStyle(el).opacity,translate:'0 0'},{opacity:0,translate:el===handover?'0 10px':'0 -9px'}],el===handover?169:203)
  }else alpha(el,0)
 }
 $('#next-wrap').hidden=true;skip.hidden=true;tools.hidden=false
 document.documentElement.classList.add('in-trust')
 holder.hidden=false
 stamp=elapsed
 window.startTrust(handoff,quick)
 if(handoff&&holder.querySelector('.pool'))handCard(holder.querySelector('.pool').getBoundingClientRect())
 if(quick&&dock){journey.start=elapsed-2;basis=[...dock,0]}
 wake()
}
window.replayWelcome=()=>{
 for(const item of outgoing)item.cancel()
 outgoing.clear()
 alpha(heads,1)
 $('#narration').textContent='';announced=-1

 mode='end'
 holder.hidden=true
 document.documentElement.classList.remove('in-trust')
  skip.textContent='Skip'
 tools.hidden=true;stage.inert=false;stage.removeAttribute('aria-hidden');feedback=journey=dock=basis=null
 breath=warm=sparkle=gathering=impulse=0
 begin()
}
choose.onclick=()=>enterTrust()
tools.onclick=()=>window.trustControls()

function render(dt){
 if(mode==='trust'){trustSculpture(dt);return}
 const t=moment

 skip.hidden=mode!=='story'||t>=20.16
 $('#next-wrap').hidden=!quiet||mode!=='story'
 if(!economise&&!quiet){
   const push=.013*smooth(t,1.5,5.2)-.012*smooth(t,9,13.6)+.008*smooth(t,15,18)-.009*smooth(t,18,22)
   room.style.transform='scale('+(1.033+push)+') translateX('+(-push*18)+'%)'
 }
 if(t!==drawn||age<1.3){
   const crosses=(a,b)=>drawn===-1||t<a&&drawn>=a||t>b&&drawn<=b||t>=a&&t<=b
   if(crosses(0,.46))intro(t)
   titles(t);counts(t)
   if(crosses(0,5.95)||crosses(12.2,19.85))sales(t)
   if(crosses(4.8,10.6))email(t)
   if(crosses(9.1,13.3))buyer(t)
   if(crosses(18,film.end))finish(t)
   drawn=t
 }
 sculpture(t,dt)
 if(ackTime<1.6)receipt(ackTime)
}
function end(skipTo){
 if(skipTo)phase=origin+tempo(endTime)
 mode='end';moment=endTime
 if(skipTo||document.activeElement===next||document.activeElement===skip)requestAnimationFrame(()=>choose.focus({preventScroll:true}))
 wake()
}
function begin(){
 if(!ready||review.open)return
 if(document.activeElement instanceof HTMLElement)document.activeElement.blur()
 window.acknowledge(false);window.clearDemoTask();prepareLetter()
 down=false;dx=dy=0;index=0;origin=phase;drawn=-1;mode='story'
 moment=quiet?quietFrames[0]:0
 if(quiet){phase=origin+tempo(moment);requestAnimationFrame(()=>next.focus({preventScroll:true}))}
 last=0;wake()
}
function wake(){if(window.cutReview)return;if(!raf&&!document.hidden&&ready)raf=requestAnimationFrame(frame)}
window.resumeWalk=()=>{
 document.body.classList.add('reveal-film')
 wake()
}
function frame(ms){
 raf=0
 if(document.body.classList.contains("in-portal")||document.body.classList.contains("in-signup")&&!document.body.classList.contains("reveal-film")){last=0;return}
 const gap=last?Math.max(0,(ms-last)*.001):.016
 last=ms
 // Bound interruptions, but don't stretch the story across a series of late frames.
 const dt=mode==='trust'?Math.min(gap,.8):gap>1 ? .06 : Math.min(.22,gap)
 if(!quiet&&last&&gap<1){
 frames++
 if(gap>.032)lost++
 if(gap>.06)slow++
 if(frames===21||slow>=7){
 if(slow>=7||lost>13)glass?.reduce(slow>=7)
 if(!economise&&slow>=7){economise=true;document.documentElement.classList.add('economy')}
 lost=frames=slow=0
 }
 }
 age+=dt;elapsed+=dt;ackTime+=dt
 if(!quiet){
 if(mode==='trust')phase+=dt*(.72+.103*sin(phase*1.02))*(1-.52*breath);else if(mode==='story'&&!review.open){
 moment=Math.min(endTime,moment+dt)
 phase=origin+tempo(moment)
 if(moment>=endTime)end(false)
 }else phase+=dt*(1.12+.21*sin(phase*1.35)-.53*c.h)
 }
 if(mode==="trust"&&!waking&&!quiet&&glass&&elapsed-stamp<.031){wake();return}
 stamp=elapsed;render(dt)
 if(mode==="trust"&&waking&&!quiet||!quiet&&(mode==='story'||glass)||down||releaseTime<2||c.sh>.002||age<1.7||ackTime<1.6)wake()
 else last=0
}
next.onclick=()=>{
 index++
 if(index>=quietFrames.length-1)end(true)
 else{moment=quietFrames[index];phase=origin+tempo(moment);wake()}
}
$('#skip-intro').onclick=()=>enterTrust(true)
go.onclick=begin
skip.onclick=()=>mode==='trust'?window.inExchange?.advance():enterTrust()
reduce.addEventListener('change',()=>{if(reel)return;quiet=reduce.matches;layout();if(mode==='story'){index=quietFrames.findIndex(k=>k>=moment);if(quiet){if(index===-1||index===quietFrames.length-1)end(true);else {moment=quietFrames[index];phase=origin+tempo(moment)}}}wake()})
document.addEventListener('visibilitychange',()=>{last=0;wake()})
window.addEventListener('resize',layout)
document.addEventListener('keydown',e=>{if(!reel&&e.key==='Escape'&&mode==='story'&&!review.open)enterTrust()})

const reel=window.cutReview
function reviewFrame(plan,local,seconds,changed){
 const {scene:id,zone}=plan
 const outside=zone==='after'||zone==='choice'
 const sinceStart=seconds-6.82
 document.body.classList.toggle('reveal-film',!plan.step||seconds>=6.68)
 age=Math.max(0,sinceStart);elapsed=seconds+3
 const tempo0=3.6+1.12*(10-6.82)
 origin=tempo0;quiet=false;ackTime=10;announced=-1
 if(changed){
  for(const a of outgoing)a.cancel()
  outgoing.clear()
  drawn=-1
  angleOfPull=-pi*.56
  feedback=null;breath=warm=sparkle=gathering=impulse=0
  const swap=document.documentElement.classList.toggle('in-trust',outside)
  stage.inert=!!outside
  holder.hidden=!outside
  skip.textContent='Skip'
  tools.hidden=!outside||holder.dataset.state==='letter'
  $('#next-wrap').hidden=true
  if(outside){
    stage.setAttribute('aria-hidden','true')
    tools.disabled=false
    skip.hidden=id!=='exchange'
  }else {
    stage.removeAttribute('aria-hidden')
    alpha(heads,1)
    feedback=journey=dock=basis=null
    prepareLetter()
  }
  layout()
 }
 if(!outside){
   moment=id==='film'?Math.min(local,endTime):0
   mode=id==='film'?(local>=endTime?'end':'story'):'idle'
   phase=moment?origin+tempo(moment)+Math.max(0,local-endTime)*1.12:3.6+age*1.12
   // Start compositing the next scene just before the backdrop starts to lift.
   if(plan.step&&seconds<6.76)return
   render(0)
   return
 }
 const after=seconds-choiceTime
 moment=endTime
 if(changed){
   mode='trust'
   let [x,y,w,angle]=track(endTime)
   const front=[bodyX+x,y,w,angle]
   const arriving=id==='choices'&&!!holder.querySelector('.pool')
   if(arriving){
      age=33;phase=origin+tempo(endTime)+(choiceTime-film.start-endTime)*1.12
      mode='end';drawn=-1;render(0);mode='trust'
      handCard(holder.querySelector('.pool').getBoundingClientRect())
      for(const el of [close,handover]){
        fadeFromFilm(el,[{opacity:1,translate:'0 0'},{opacity:0,translate:el===handover?'0 10px':'0 -9px'}],el===handover?169:203)
      }
   }
   for(const el of [hub,close,handover,heads,...all('#frames>*'),trail,glow,relay,$('#spill'),welcome]){
    if(!arriving||![hub,close,handover].includes(el))alpha(el,0)
   }
   tools.hidden=holder.dataset.state==='letter'
   skip.hidden=id!=='exchange'
   room.style.setProperty('--dusk','0')
   room.style.transform='scale(1.033)'
   stack(orb,1)
   anchor()
   if(!dock)return
   const dest=[...dock,0],base=plan.spots
   const isSmall=holder.dataset.state==='letter'
   if(zone==='choice'&&!isSmall)base.choice=dest
   if(isSmall)base.eye=dest
   const pos=(el)=>{
     if(!el)return
     const a=el.getBoundingClientRect(),b=world.getBoundingClientRect()
     return [(a.x+a.width/2-b.x)/scale-176,(a.y+a.height/2-b.y)/scale,a.width/scale,0]
   }
   const home=base.choice||pos(holder.querySelector('.being'))||[0,65,70,0]
   let from=dest,duration=.01,kind='idle'
   if(id==='choices'){from=front;duration=.715;kind='arrival'}
   if(isSmall){from=home;duration=.505;kind='review'}
   if(id==='return'&&base.eye){from=base.eye;duration=.435;kind='return'}
   if(id==='exchange'){from=home;duration=.72;kind='saved'}
   journey={from,duration,start:elapsed-local,kind}
   if(id==='saved'){
     const n=holder.querySelectorAll('.gather-light path').length/2
     carried=Array.from({length:n},(_,i)=>elapsed-local+.321+i*.019)
   }else carried=[]
   if(id==='saved'||id==='saving'){
     feedback={kind:id==='saved'?'ok':'save',start:elapsed-local,bearing:-pi*.56}
     sparkle=id==='saved'?1:0
   }
   window.inExchange?.measure()
 }
 if(id==='hub')return
 if(!journey||!dock)return
 journey.start=elapsed-local
 phase=origin+tempo(endTime)+(choiceTime-film.start-endTime)*1.12+after*.72+.085*sin(after*.8)
 if(id==='saving')breath=1-Math.exp(-local*7.4)
 if(id==='saved')breath=Math.exp(-local*9)
 render(0)
}

startGlass()
function launch(){
 layout()
 phase=3.6
 ready=true
 if(reel){world.classList.add('ready');reel.start(reviewFrame,film);return}
 render(0)
 world.classList.add('ready')
 if(['#choices','#progressor','#exchange','#postcode','#exchange-postcode','#start','#start-postcode','#memo'].includes(window.startView))enterTrust(true)
 else if(window.startView==='#handover'){
  if(quiet)end(true)
  else {begin();moment=17.21;phase=origin+tempo(moment)}
 }
 wake()
}
Promise.race([document.fonts.ready,new Promise(res=>setTimeout(res,1100))]).then(launch)
document.fonts.ready.then(layout)
})()
