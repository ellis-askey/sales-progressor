(()=>{
'use strict'
const $=s=>document.querySelector(s), all=s=>[...document.querySelectorAll(s)]
const world=$('#world'), stage=$('#stage'), orb=$('#orb'), cv=$('canvas'), spare=$('#backup'), room=$('#room div')
const welcome=$('#welcome'), heads=$('#heads'), hub=$('#hub'), close=$('#close'), go=$('#go'), skip=$('#skip'), next=$('#next'), theme=$('#theme'),choose=$('#choose'),handover=$('#handover-action'),tools=$('#tools')
const reduce=matchMedia('(prefers-reduced-motion:reduce)')
const quietFrames=[1.87,5.04,10.18,13.86,15.56,17.28,18.71,21.96,23.64,25.63,27.85]
const clamp=n=>Math.min(1,Math.max(0,n)),mix=(a,b,k)=>a+(b-a)*k, sin=Math.sin,cos=Math.cos,pi=Math.PI
const ease=v=>v*v*(3-2*v),smooth=(t,a,b)=>ease(clamp((t-a)/(b-a)))
const out=v=>1-(1-v)**4, flow=v=>v*v*v*(v*(v*6-15)+10)
const bump=(v,c,w)=>Math.exp(-(((v-c)/w)**2))
const settle=n=>1-Math.cos(n*6.6)*(1-n)**3.6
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
 fileY=low-271;dueY=low-250;paperY=low-296;buyerY=low-298;legalY=low-246;hubY=low-(wide?255:268)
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
window.refreshWelcomeTheme=()=>{setThemeLabel();if(window.cutReview)window.cutReview.repaint?.();else wake()}
setThemeLabel()
const headings=all('.headline').map(element=>({element,words:[...element.querySelectorAll('span')]}))
const times=[.14,2.74,6.02,12.85,16.07,19.04,24.14,26.17]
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
 words.forEach((word,j)=>{
 const relay=i===5||i===6
 const u=out(clamp((t-a-(relay?.024:.035)*j)/(relay?.42:.51)))
 place(word,0,(relay?8:14)*(1-u)-8*z,1-.018*(1-u))
 alpha(word,u)
 blur(word,(1-u)*(relay?1.25:3.5)+(relay?.8:1.8)*z)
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
   for(const [name,at] of [['files',17.87],['hub',24.87]]){
     const u=out(clamp((t-at)/.185))
     const pair=$('[data-figure="'+name+'"]').children
     for(let i=0;i<2;i++){
        const q=i?1-u:u;alpha(pair[i],1-q);blur(pair[i],q*2.4)
        style(pair[i],'translate','0 '+fixed((i?1:-1)*3.5*q)+'px')
     }
   }
   return
 }
 const r=t>=17.87?2:3,h=t>=24.87?1:0
 if(r!==reminders){reminders=r;setCount.files(r)}
 if(h!==needs){needs=h;setCount.hub(h)}
}
function date(i,num,warm){
 leaves[i].forEach((el,j)=>{
 const v=num-j,f=Math.abs(v)
 if(f>=1){alpha(el,0);return}
 alpha(el,1-smooth(f,.23,.76));place(el,0,-v*15,1-.084*f,0,v*86)
 blur(el,1.05*sin(f*pi))
 el.style.background=warm?'var(--blush)':'var(--faint)'
 el.style.color=warm?'var(--red)':'var(--fg)'
 })
}
function card(i,settings){
 const [x,y,s,r,h,a,rx,ry,soft]=settings,el=files[i]
 alpha(el,a);if(a<.001)return
 place(el,bodyX+x,y,s,r,rx,ry)
 style(el,'height',fixed(h)+'px');blur(el,soft)
}

const chase=$('#schedule'),due=$('#deadline'),mail=$('.mail-icon'),response=$('#response'),leafLights=all('.reflection')
const turns=[20.82,21.63,22.44]
// Same property, different destination. Anchor both address rows to the
// same track while the deadline folds away and the Hub header opens above it.
const hubProgress=t=>flow(clamp((t-24)/.81))
const hubSeam=24.404
const roll=(t,at)=>flow(clamp((t-at+.222)/.467))
function responseBadge(t){
 const wait=smooth(t,20.47,20.93)+smooth(t,22.31,22.76)
 const j=wait>=1?1:0,frac=wait-j
 const widths=[88,132,95],bg=['--mint','--cream','--blush'],fc=['--green','--amber','--red']
 const colour=palette=>'color-mix(in srgb,var('+palette[j]+') '+fixed(100*(1-frac))+'%,var('+palette[j+1]+'))'
 style(response,'width',fixed(mix(widths[j],widths[j+1],frac))+'px')
 style(response,'backgroundColor',colour(bg));style(response,'color',colour(fc))
 const missed=bump(t,22.753,.163)
 style(response,'boxShadow',missed<.005?'none':'0 0 0 '+fixed(4*missed)+'px rgba(255,106,68,'+fixed(.13*missed)+')')
 badges.forEach((b,i)=>{
 const v=wait-i
 alpha(b,1-smooth(Math.abs(v),.09,.78));place(b,0,-v*13,1-.04*Math.abs(v));blur(b,Math.abs(v)*1.42)
 })
 checkmark(badges[0],t,19.14,.27)
}
function sales(t){
 const focus=flow(clamp((t-2.47)/.93)),send=smooth(t,5.696,6.483),away=smooth(t,11.19,11.99)
 const back=smooth(t,15.94,16.73),done=flow(clamp((t-17.84)/.67)),lift=flow(clamp((t-18.87)/.96))
 const hubLift=hubProgress(t)
 const shelf=$('#list-label')
 const label=smooth(t,16.12,16.64)*(1-smooth(t,18.88,19.31))
 alpha(shelf,label);place(shelf,bodyX,fileY-40+31*done+10*(1-label))
 const arrived=smooth(t,16.46,16.53)
 alpha(clear,arrived)
 const land=bump(t,16.586,.09)
 place(clear,0,1.18*land,1+.085*land-.018*bump(t,16.74,.07))
 clear.style.setProperty('--reveal',fixed(smooth(t,16.48,16.68)))
 alpha(calendar[0],1-back)
 alpha(calendar[1],1-smooth(t,24.18,24.40))
 const detailOut=1-smooth(t,2.597,2.965)
 alpha(files[2].querySelector('.address'),Math.max(detailOut,smooth(t,16.57,16.823)*(1-smooth(t,18.94,19.35))))
 alpha(files[1].querySelector('.address'),Math.max(detailOut,smooth(t,16.45,16.701)))
 alpha(files[0].querySelector('.address'),(1-smooth(t,5.78,5.984))+smooth(t,16.488,16.564))
 const open=focus*(1-send)*(1-back)
 date(0,smooth(t,3.22,3.76),false)
 date(1,1+turns.reduce((n,a)=>n+roll(t,a),0),t>22.43);date(2,4,false)
 alpha(first,smooth(open,.71,.965));place(first,0,(1-open)*-13)
 const fold=smooth(t,24.04,hubSeam)
 alpha(second,smooth(lift,.686,.966));place(second,0,-16*(1-lift)-14*fold)
 style(second,'borderTopColor',fold?'color-mix(in srgb,var(--line) '+fixed(100*(1-fold))+'%,transparent)':'')
 alpha(second.querySelector('small'),1-smooth(t,24.24,hubSeam))
 alpha(response,1-smooth(t,24.25,hubSeam))
 const strike=bump(t,3.23,.146),ring=bump(t,4.4,.135),spark=bump(t,5.36,.162)
 place(calendar[0],0,2.3*strike,1-.088*strike+.046*bump(t,3.48,.144))
 alpha(leafLights[0],strike*.74)
 const flip=turns.reduce((n,a)=>n+bump(t,a+.11,.14),0)
 place(calendar[1],0,-1.8*flip,1+.04*flip)
 alpha(leafLights[1],.46*flip+.6*bump(t,19.97,.142))
 ribbon(chase,1-smooth(t,4.29,5.59))
 place(chase,0,0,1-.012*ring+.008*spark)
 place(mail,0,-3.1*spark,1+.17*spark,9*sin((t-5.36)*14)*spark)
 digits.forEach((el,i)=>{
 const v=i<3?0:flow(clamp((t-4.29-.038*(4-i))/.436))
 for(let j=0;j<2;j++){
 let e=el.children[j];alpha(e,1-Math.abs(v-j));place(e,0,(j-v)*22);blur(e,1.45*sin(pi*v))
 }
 })
 responseBadge(t)
 const light=smooth(t,19.28,19.94)+smooth(t,22.17,22.83)
 ribbon(due,light>1?2-light:light)
 alpha(due,1-smooth(t,24.015,24.305))
 place(due,0,-18*hubLift,1-.019*bump(t,22.48,.109))
 for(let i=0;i<3;i++){
 const a=clamp((t-.105*i-.02)/.96),fly=settle(a)
 const bounce=bump(t,1.11+.217*(2-i),.16)
 let v=[[-5,7,-3][i]+(1-fly)*[92,-84,90][i],fileY+i*92+(1-fly)*102-1.7*bounce,.94+.045*fly+.006*bounce,[-1.86,1.35,-.935][i]+(1-fly)*[8,-12,9][i],81,smooth(a,0,.49),18*(1-fly),[5,-4,2][i]*(2-fly),5*(1-clamp(a*2))]
 v=blend(v,i===0?[0,dueY,1,0,224,1,0,0,0]:
 [i===1?2:-4,dueY+145+i*12,1-.05*i,i===1?1:-1.5,81,.84,0,0,.2*i],focus)
 v=blend(v,[0,paperY+((i===0)?15:177),.94-i*.025,-2+i*1.4,81,0,2,0,i],send)
 v=blend(v,[0,paperY+94,.67,0,81,0,42,0,4],away)
 if(t>15.72){
 const s=i===0?flow(clamp((t-15.98)/.61)):smooth(t,16.06+.048*i,16.71+.047*i)
 v=blend(i===0?[0,buyerY,.99,0,285,0,0,0,0]:[0,buyerY+146,.86,0,82,0,14,0,1.5],
 [0,fileY+i*92,1,0,81,1,0,0,0],s)
 if(i===0)v=blend(v,[0,fileY-19,.94,0,64,0,3,0,1.65],done)
 else {
 v[5]*=smooth(t,16.17+.068*i,16.452+.103*i); v[1]-=(62*done+2.6*bump(t,18.48,.128))
 v=blend(v,i===1?[0,legalY,1,0,224,1,0,0,0]:[0,legalY+156,.952,-1.65,81,.74,0,0,.45],lift)
 v=blend(v,[0,hubY+55,1,0,141,i===1?1:0,0,0,0],hubLift)
 if(i===1&&t>=24){
   v[4]=mix(224,141,fold)
   if(t>=hubSeam)v[5]=0
 }
 if(i!==1)v[5]*=1-fold
 }
 }
 files[i].style.setProperty('--glint',(-122+245*smooth(t,.53+(2-i)*.21,1.28+(2-i)*.21))+'%')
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
const paper=$('#letter'),underline=$('.task-ink path'),item=$('.task-ink'),signoff=$('#signoff span'),sent=$('#sent'),portal=$('#portal'),profile=$('#profile'),portrait=$('.portal-image img')
stack(paper,5);stack(portal,6)
function email(t){
 const unfold=flow(clamp((t-5.82)/.86)),op=smooth(t,5.871,6.22)*(1-smooth(t,11.79,12.015))
 alpha(paper,op)
 if(op>0){
 const topFold=smooth(t,10.99,11.48),bottomFold=smooth(t,11.14,11.64)
 const tuck=flow(clamp((t-11.39)/.65))
 const emerge=1-unfold
 // The seal and both folded thirds actually arrive at the glass seam.
 place(paper,bodyX-9*emerge,paperY+emerge*45-124*tuck,1-.084*emerge-.61*tuck,2.7*emerge+2*sin(tuck*pi),-7*emerge+18*sin(pi*tuck),-4*sin(pi*tuck))
 let top=8*emerge+33.295*(1-Math.max(0,cos(pi*topFold))),bottom=8*emerge+33.295*(1-Math.max(0,cos(pi*bottomFold)))
 style(paper,'clipPath',top+bottom<.2?'none':'inset('+fixed(top)+'% 0 '+fixed(bottom)+'% 0 round '+fixed(22-9*bottomFold)+'px)')
 alpha($('#fold'),emerge*.46+sin(topFold*pi)*.28)
 alpha($('#flap'),smooth(t,11.1,11.21))
 alpha($('#lower'),smooth(t,11.24,11.36))
 $('#lower').style.setProperty('--turn',fixed(180*bottomFold)+'deg')
 $('#flap').style.setProperty('--turn',fixed(-180*topFold)+'deg')
 blur(paper,1.6*smooth(t,11.84,12.01))
 const brand=out(clamp((t-6.14)/.44))
 alpha($('.sender'),brand);place($('.sender'),0,(1-brand)*14)
 const rec=smooth(t,6.32,6.6)
 alpha($('.recipient'),rec);place($('.recipient'),6*(1-rec),0)
 subject(t-6.46);message(t-7.08)
 const inscribe=out(clamp((t-8.58)/.44))
 alpha(item,inscribe);place(item,0,7*(1-inscribe))
 underline.style.strokeDashoffset=1-flow(clamp((t-8.79)/.57))
 const c=clamp((t-8.99)/.57)
 alpha(signoff,smooth(c,0,.63));place(signoff,0,(1-settle(c))*13,.94+.06*settle(c))
 }
 const note=smooth(t,11.83,12.106)*(1-smooth(t,12.804,13.054))
 alpha(sent,note);place(sent,bodyX,paperY+149+10*(1-note))
 checkmark(sent,t,11.85,.344)
}
const relay=$('#relay'),touch=$('#touch'),confirm=$('#confirm'),success=$('#success'),answer=$('#success span:last-child')
function buyer(t){
 const enter=flow(clamp((t-12.48)/.72)),leave=flow(clamp((t-15.98)/.61))
 const opacity=smooth(t,12.68,13.15)*(1-smooth(t,16.56,16.728))
 alpha(portal,opacity)
 // Carry the same pen mark to its row as the portal folds back into the list.
 const carried=quiet?0:smooth(t,15.933,15.989)*(1-smooth(t,16.654,16.728))
 alpha(relay,carried)
 if(carried>0){
   const u=clamp((t-15.934)/.589),v=ease(u),arch=sin(v*pi)
   const start=-((answer.offsetWidth+9)*.5)
   place(relay,bodyX+mix(start,131,v),mix(buyerY+252,fileY+40.5,v)+arch*21+1.18*bump(t,16.586,.09),.917+.078*bump(t,16.586,.09)+.164*arch,arch*-11)
 }
 if(!opacity)return
 place(portal,bodyX+(1-enter)*-12,mix(buyerY,fileY,leave)+(1-enter)*64,.90+.10*enter,2*(1-enter),7*(1-enter),-4*(1-enter))
 style(portal,'height',fixed(294-213*leave)+'px')
 const windowBox=$('.portal-image')
 const crop=flow(clamp((t-15.977)/.515))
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
 const details=smooth(t,16.312,16.51)
 alpha(job,details);place(job,0,4*(1-details))
 alpha(profile,1-smooth(t,15.98,16.22))
 alpha($('.confirm-wrap'),1-smooth(t,16.01,16.29))
 place(portrait,0,0,1.085-.085*out(clamp((t-12.56)/3.37)))
 const ring=bump(t,13.27,.124)
 const wavelet=out(clamp((t-13.19)/.83))
 place(profile,0,0,.84+.16*enter+.13*ring-.035*bump(t,13.48,.124))
 alpha($('.echo'),.84*(1-wavelet)*smooth(t,13.16,13.25));place($('.echo'),0,0,1+.85*wavelet)
 profile.style.boxShadow='0 4px 15px #23161319, 0 0 '+fixed(32*ring)+'px '+fixed(9*ring)+'px rgba(255,195,129,'+fixed(.69*ring)+')'
 const copy=out(clamp((t-12.99)/.71))*(1-smooth(t,16.032,16.246))
 alpha($('.confirm-copy'),copy);place($('.confirm-copy'),0,12*(1-copy)-32*leave)
 // Stay fully readable through the press. The ink changes in the same
 // surface and the paper springs back, without closing to a blank centre.
 const hit=bump(t,14.455,.100),returning=bump(t,14.64,.098)
 const ready=out(clamp((t-13.11)/.373))
 const switched=flow(clamp((t-14.492)/.354))
 const k=1-.033*hit+.008*returning
 const entering=10*(1-ready)
 const tapPoint=smooth(t,14.245,14.45)*(1-smooth(t,14.484,14.681))
 const wave=out(clamp((t-14.393)/.732))
 // Roll the two opaque faces in one mask. Never dissolve one label over the other.
 const face=$('.confirm-wrap')
 place(face,0,entering+1.2*hit,k)
 face.style.setProperty('--cast-alpha',fixed((1-switched)*ready))
 alpha(confirm,switched===1?0:ready)
 place($('#confirm span'),0,-26*switched,1-.025*hit)
 success.style.clipPath=switched<1?'inset('+fixed(100*(1-switched))+'% 0 0 0)':'none'
 alpha($('#confirm i'),(1-smooth(t,14.46,14.79))*smooth(t,14.38,14.46))
 place($('#confirm i'),0,0,.07+wave*1.57)
 alpha(touch,tapPoint*.86)
 place(touch,2*(1-tapPoint),2+4*(1-tapPoint),1-.4*hit)
 alpha(success,switched>0?1:0)
 place(answer,0,26*(1-switched))
 checkmark(success,t,14.644,.406,26*(1-switched))
 if(t>=15.932)alpha(success.querySelector('.proof'),1-smooth(t,15.933,16.014))
}

function finish(t){
 const arrive=hubProgress(t),reply=out(clamp((t-24.47)/.45))
 // A matched cut avoids two copies of the type showing through the glass.
 alpha(hub,t>=hubSeam?1:0)
 place(hub,bodyX,mix(legalY-55,hubY,arrive))
 const bound=55*(1-smooth(t,hubSeam,24.79))
 hub.style.clipPath=(bound>.01)?'inset('+fixed(bound)+'px 0 0 round 23px)':'none'
 const title=smooth(t,24.495,24.745)
 alpha($('.hubTitle'),title);place($('.hubTitle'),0,9*(1-title))
 const badge=$('#hub .badge'),arrived=out(clamp((t-hubSeam)/.326))
 alpha(badge,arrived);place(badge,0,10*(1-arrived))
 alpha($('#hub .person small'),arrived)
 const task=$('.actionRow .task')
 if(task){alpha(task,reply);place(task,0,5*(1-reply),.94+.06*reply)}
 const bell=$('.ringer')
 const swing=clamp((t-24.779)/.82),spark=bump(t,24.853,.113)
 place(bell,0,0,1+.15*spark,sin(swing*3.5*pi)*-23*(1-swing)**2)
 bell.style.setProperty('--spread',fixed(1.34+2.18*smooth(t,24.755,25.18)))
 bell.style.setProperty('--peal',fixed(spark))
 interactive(hub,t>25.01)
 const final=out(clamp((t-26.16)/.78))
 alpha(close,final);place(close,copyX,(wide?H*.399:top)+12*(1-final))
 blur(close,(1-final)*3)
 const under=out(clamp((t-26.45)/.81))
 alpha($('#close p'),under);place($('#close p'),0,9*(1-under))
 const repeat=out(clamp((t-26.82)/.71))
 alpha(handover,repeat);place(handover,copyX,(wide?H*.4+127:hubY+220)+(1-repeat)*12)
 interactive(handover,t>=26.97)
 hub.classList.toggle('companion',t>=26.81)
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


// The card edges and the light share one coordinate system. The weight stays in the
// body while its leading edge makes contact with a particular piece of the sale.
let keys=[],routes=[],head
function direct(){
 head=wide?8:top+74
 const mid=(y,q=.5)=>mix(head,y,q)
 const fit=(y,max,f=1.19)=>Math.min(max,Math.max(96,(y-head)*f))
 const start=wide?424:Math.min(363,opening*1.15)
 const silver=fit(fileY,326,1.23)
 const read=fit(dueY,326,1.24)
 const work=fit(paperY,275,1.44)
 const noteY=mid(paperY,.516)
 const receive=paperY+24
 const openY=mid(buyerY,.503),buyerSize=fit(buyerY,252,1.12)
 const at=buyerY+112
 const clearY=mid(fileY-37,.477),rest=fit(fileY-37,260,1.10)
 const dial=fit(legalY,297,1.167),dialY=mid(legalY,.49)
 const lastSize=fit(hubY,292,1.108)
 const seal=Math.min(309,work*1.36)
 const dateX=130.5,alarmY=dueY+41.5
 const small=clamp((H-510)/175)
 // [second, horizontal, vertical, diameter, bank]. Digits and locations below
 // match their receipts even on short screens, in landscape and at large type.
 keys=[
 [0,0,startY,start,0],
 [.66,0,mid(fileY,.55),silver*.91,0],
 [1.5,0,mid(fileY,.49),silver,-2],
 [2.19,3,mid(fileY,.49),silver,-2],
 [2.54,0,mid(fileY,.46),silver*1.04,-4],
 [2.99,42,mid(dueY,.66),read*.887,-19],
 [3.235,67,mid(dueY,.743),read*.732,-24],
 [3.73,36,mid(dueY,.53),read*1.072,-5],
 [4.42,11,mid(dueY,.49),read*1.15,1],
 [4.94,4,mid(dueY,.5),read*1.144,0],
 [5.42,-31,mid(dueY,.615),read*.973,9],
 [5.796,-51,mid(dueY,.74),read*.835,17],
 [6.28,-6,noteY+12,work*1.14,-3],
 [6.78,0,noteY,work,0],
 [9.95,0,noteY,work,0],
 [10.94,0,noteY,work,0],
 [11.33,0,noteY-4,work*1.048,1],
 [11.886,0,receive,seal*.945,0],
 [12.11,0,receive-6,seal,0],
 [12.29,-5,receive-11,seal*.956,-4],
 [12.57,-32,receive-42,138,-20],
 [12.79,-73,receive-59,55,7],
 [12.942,-63,receive-1,39,-24],
 [13.07,22,at-6,29,-64],
 [13.235,121,at,23,-100],
 [13.335,121,at,4,-81],
 [13.51,118,buyerY+41,59,-12],
 [13.967,5,openY+1,buyerSize*.994,3],
 [14.21,0,openY,buyerSize,0],
 [14.489,0,openY+8,buyerSize*.933,0],
 [14.92,0,openY,buyerSize*.99,0],
 [15.94,0,openY,buyerSize,0],
 [16.655,12,clearY+8,rest*.9,-7],
 [17.143,0,clearY,rest,0],
 [17.895,0,clearY,rest,0],
 [18.49,0,clearY+13,rest*1.07,0],
 [18.93,0,clearY+13,rest*1.07,0],
 [19.61,27,dialY+25,dial*.87,-10],
 [19.94,46,mid(legalY,.69),dial*.813,-18],
 [20.341,0,dialY-3,dial*1.022,1],
 [20.57,0,dialY,dial,0],
 // Follow the last page, catch the overdue signal on the near fold,
 // then make one answering swing towards the bell on the opposite side.
 [22.43,0,dialY,dial,0],
 [22.70,9,dialY+4,dial*.957,3],
 [23.113,32,mid(legalY,.584),dial*.822,12],
 [23.238,29,mid(legalY,.565),dial*.843,9],
 [23.65,5,dialY-5,dial*.963,-5],
 [23.971,2,dialY-2,dial*.924,-2],
 [24.218,-8,dialY-5,dial*.90,2],
 [24.608,-39,mid(hubY,.588),lastSize*.757,14],
 [24.733,-41,mid(hubY,.599),lastSize*.733,15],
 [25.239,1,endY-1,lastSize*1.008,-1],
 [25.71,0,endY,lastSize,0],
 [27.84,0,endY,lastSize,0]
 ]
 // The light travels in the margins. It catches a rim when the object
 // reacts. No track passes over the clock, the recipient or the status.
 const edge=165
 routes=[
 {hue:0,tail:.207,k:.96,pts:[[2.91,64,mid(dueY,.682)],[3.042,94,dueY-28],[3.184,123,dueY+5],[3.251,dateX,dueY+15]]},
 {hue:0,tail:.24,k:.87,pts:[[3.743,149,alarmY+19],[3.925,edge,alarmY+51],[4.159,edge,dueY+144],[4.305,157,dueY+168],[4.405,149,dueY+174]]},
 {hue:0,tail:.235,k:.93,pts:[[5.344,-144,dueY+173],[5.554,-edge,dueY+138],[5.735,-edge,dueY+29],[5.914,-128,dueY-16],[6.054,-31,mid(dueY,.648)]]},
 {hue:0,tail:.178,k:.86,flight:true,pts:[[12.618],[13.216]]},
 {hue:0,tail:.207,k:.77,pts:[[19.708,149,legalY+175],[19.854,edge,legalY+136],[19.996,157,legalY+45],[20.155,106,legalY-16],[20.294,4,dialY+14]]},
 {hue:2,tail:.166,k:.71,pts:[[22.72,151,legalY+111],[22.84,edge,legalY+82],[22.965,edge-5,legalY+14],[23.09,122,legalY-21],[23.195,32+dial*.146,mid(legalY,.578)+dial*.16]]},
 {hue:2,tail:.162,k:.76,pts:[[24.43,-25-lastSize*.145,mid(hubY,.529)+lastSize*.138],[24.57,-101,hubY-36-27*small],[24.729,-133,hubY-11],[24.837,-142.5,hubY+27]]}
 ]
}
function track(t){return path(t,keys)}
const trail=$('#comet'),paths=all('#comet path'),glow=$('#glow'),tint=$('#threadGlass')
let hue=-1
function streak(t){
 const route=routes.find(v=>t>=v.pts[0][0]&&t<=v.pts.at(-1)[0]+v.tail)
 if(!route||quiet){alpha(trail,0);alpha(glow,0);return}
 const {pts,k,tail,flight}=route,first=pts[0][0],last=pts.at(-1)[0]
 const a=Math.max(first,t-tail),b=Math.min(t,last)
 const strength=smooth(t,first,first+.086)*(1-smooth(t,last,last+tail))
 if(hue!==route.hue){
   hue=route.hue
   const colors=hue===0?['#9995c9','#757cbe','#aad9ed']:['#f6ad99','#f5684b','#ffdec0']
   for(const [i,name] of ['--trailing','--leading','--tip'].entries())world.style.setProperty(name,colors[i])
 }
 const spline=flight?keys:pts
 const at=n=>path(mix(a,b,n),spline)
 const [x,y]=at(1),[sx,sy]=at(0)
 const dist=Math.hypot(x-sx,y-sy)
 if(dist<.22){alpha(trail,0);alpha(glow,0);return}
 const terminal=bump(t,last,.078)
 alpha(glow,terminal*(flight?0:.68*k))
 place(glow,bodyX+x,y,.86+.26*terminal)
 place(trail,bodyX,0)
 alpha(trail,strength*k)
 for(const [name,value] of [['x1',sx],['y1',sy],['x2',x],['y2',y]])tint.setAttribute(name,fixed(value))
 // Construct a lens travelling tangent to the curve. A dark bevel and a
 // white edge converge on the tip. Both fade through the surface together.
 const samples=24,upper=[],lower=[],line=[],shadow=[]
 const breadth=Math.min(1,dist/48)*(.71+.29*strength)*(flight?1.28:hue===2?.66:1)
 for(let i=0;i<=samples;i++){
   const u=i/samples
   const [px,py]=at(u),[xx,yy]=at(Math.min(1,u+.02)),[ox,oy]=at(Math.max(0,u-.02))
   const width=breadth*Math.pow(Math.max(0,sin(u*pi)),.7)*(.61+2.44*u)
   const denom=Math.max(.0001,Math.hypot(xx-ox,yy-oy))
   const nx=-(yy-oy)*width/denom,ny=(xx-ox)*width/denom
   const coord=z=>fixed(px+nx*z)+' '+fixed(py+ny*z)
   upper.push(coord(1));lower.push(coord(-1))
   if(i>5)line.push(coord(.49))
   if(i>10)shadow.push(coord(-.83))
 }
 const hull='M'+upper.join('L')+'L'+lower.reverse().join('L')+'Z'
 paths[0].setAttribute('d',hull)
 paths[1].setAttribute('d',hull)
 paths[2].setAttribute('d','M'+line.join('L'))
 paths[3].setAttribute('d','M'+shadow.join('L'))
}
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
let glass=null,reliefs=null
function fallback(){
 spare.hidden=true
 if(reliefs){reliefs.forEach(el=>el.hidden=false);return}
 reliefs=Array.from({length:6},(_,i)=>{
 const el=new Image()
 el.alt='';el.className='relief';el.src='/welcome/2-'+i+'.png'
 el.style.opacity='0'
 orb.appendChild(el);return el
 })
}
function startGlass(){
 try {glass=window.makeCurrent(cv)}catch(e){console.warn(e);glass=null}
 cv.hidden=!glass;if(!glass)fallback();else if(reliefs)reliefs.forEach(el=>el.hidden=true)
}
cv.addEventListener('webglcontextlost',ev=>{ev.preventDefault();glass=null;cv.hidden=true;fallback();wake();window.cutReview?.repaint?.()})
cv.addEventListener('webglcontextrestored',()=>{startGlass();wake();window.cutReview?.repaint?.()})
function sculpture(t,dt){
 let [x,y,w,tilt]=track(t)
 const nod=quiet?0:bump(ackTime,.25,.152)-.41*bump(ackTime,.478,.133)
 y+=13*nod;tilt-=6*nod;w*=1-.074*nod
 const lift=quiet?1:out(clamp(age/1.04))
 place(orb,bodyX+x,y+(1-lift)*18,w/356*(.76+.24*lift),tilt)
 alpha(orb,lift)
 interactive(orb,mode!=='story'&&!!glass)
 stack(orb,(t>11.983&&t<13.303)?10:1)
 const sun=$('#ambient'),shadow=$('#floor')
 const catchLight=smooth(t,22.901,23.779),passLight=smooth(t,24.064,24.773)
 const a=smooth(t,23.064,23.59)*(1-smooth(t,24.408,25.11))
 const gather=smooth(t,2.104,3.413)*(1-smooth(t,5.02,5.959))+.41*Math.max(0,nod)
 const flight=smooth(t,12.33,12.78)*(1-smooth(t,13.248,13.517))
 const work=smooth(t,5.14,5.87)*(1-smooth(t,6.161,6.87))
 const letter=smooth(t,6.03,6.881)*(1-smooth(t,12.203,12.713))
 const clock=smooth(t,19.638,20.376)*(1-smooth(t,22.962,23.36))
 // The minute hand gathers speed, then catches at the top as each leaf turns.
 const handPhase=2*pi*turns.reduce((s,c)=>s+flow(clamp((t-c+.525)/.789)),0)
 const wind=-.24*bump(t,2.896,.284)+.32*bump(t,3.69,.375)-.462*bump(t,5.846,.278)+.515*bump(t,12.632,.228)-.469*bump(t,19.887,.313)+.168*bump(t,23.18,.24)-.192*bump(t,24.427,.24)
 const angle=1.18*wind
 const typing=.43*bump(t,6.872,.22)+.38*bump(t,7.50,.15)+.45*bump(t,8.118,.29)+.46*bump(t,8.64,.17)+.61*bump(t,9.31,.142)
 const caught=bump(t,11.923,.185)
 const resolved=smooth(t,14.78,15.44)*(1-smooth(t,17.59,18.911))+.86*bump(ackTime,.47,.376)
 // Project the attraction into the local coordinates of the banked glass.
 const pivot=smooth(t,23.45,24.316)
 const goal=t<4.88?[130.5,dueY+40.5]:t<6.27?[-128,dueY+180]:t<12.56?[0,paperY+108]:
 t<14.05?[121,buyerY+112]:t<16.15?[-76,buyerY+252]:t<18.8?[131,fileY+40]:
 [mix(130,-142.5,pivot),mix(legalY+41+74*smooth(t,22.445,22.84),hubY+28,pivot)]
 const direction=Math.atan2(y-goal[1],goal[0]-x)+tilt*pi/180
 const lean=.97*bump(t,2.997,.259)+.87*bump(t,5.828,.237)+.47*bump(t,11.55,.178)+.43*bump(t,13.704,.191)+.47*bump(t,14.497,.175)+.713*bump(t,16.535,.286)+.84*bump(t,20.004,.282)+.85*bump(t,24.508,.279)
 const recoil=.59*bump(t,3.415,.224)+.72*bump(t,6.041,.278)+.68*caught+.62*bump(t,13.81,.22)+.66*bump(t,15.13,.231)+.56*bump(t,16.935,.22)+.42*bump(t,20.32,.2)+.51*bump(t,24.941,.198)
 const data={t:phase,day:dayTheme(),gather,work,alert:a,letter,clock,wind,angle,funnel:smooth(t,2.24,4.46),rise:catchLight+passLight,hands:handPhase,flight,
 reach:[cos(direction),sin(direction),lean+.69*bump(t,23.086,.249),recoil+.49*bump(t,23.369,.174)],response:[typing,caught,resolved,0]}
 place(shadow,bodyX+x*.7,y+w*.403,w/350*(1+.14*gather))
 alpha(shadow,.74*lift*(1-flight))
 place(sun,bodyX+x,y,w/263*(1+.24*a+.135*gather))
 alpha(sun,lift*(1-.51*letter))
 const heat=a*(.65+.35*catchLight)*(1-passLight)
 sun.style.setProperty('--ray',heat>0?'rgba(255,'+Math.round(172-41*heat)+','+Math.round(102-22*heat)+','+fixed((data.day?.42:.4)-.08*heat)+')':resolved>0?'rgba(91,240,186,'+(.4*resolved)+')':'')
 const ref=smooth(t,1.79,2.68)*(1-smooth(t,5.54,6.21))
 files[0].style.setProperty('--br',fixed(ref*(.46+.39*gather)))
 files[0].style.setProperty('--x',fixed(50+.53*x)+'%')
 files[1].style.setProperty('--br',fixed(.47*bump(t,22.98,.21)+.62*bump(t,20.152,.189)))
 files[1].style.setProperty('--x',fixed(87-13*catchLight)+'%')
 hub.style.setProperty('--br',fixed(.9*bump(t,24.787,.307)))
 hub.style.setProperty('--x',fixed(6+84*smooth(t,24.8,25.616))+'%')
 const spill=$('#spill')
 place(spill,bodyX+x*.9,y+w*.24,w/260,tilt)
 alpha(spill,.84*ref+.34*heat)
 const dusk=turns.reduce((s,c)=>s+bump(t,c-.165,.22),0)
 room.style.setProperty('--dusk',fixed(dusk*(economise ? .62 : .81)))
 pressure(dt)
 lastShape=data
 if(glass)glass.draw(data,c)
 else{
 // On devices without WebGL, keep one silhouette while the bell holds.
 // Let the dial reveal it directly, then dissolve to the resting form.
 const warning=smooth(t,22.83,23.04)*(1-smooth(t,24.46,24.931))
 const sample=[1,gather,work,warning,letter,clock]
 let base=1
 for(let i=5;i>=0;i--){
 const k=sample[i]
 const opacity=k*base
 base*=1-k
 const tile=reliefs[i]
 if(i===3&&opacity>.01)style(tile,'filter','saturate('+fixed(.62+.20*heat)+')')
 alpha(tile,opacity)
 if(opacity>.01)place(tile,0,0,1-.05*gather+.03*a+.026*recoil,wind*23+(quiet?0:3*sin(phase*.77)))
 }
 }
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
const endTime=27.84
// Accelerate matter during turns, not during reading. The text and dwell times
// stay on a wall clock even when only the undercurrent is moving.
const tempo=v=>.99*v+.105*sin(1.46*v)+.92*smooth(v,2.42,3.89)+1.13*smooth(v,5.06,6.533)
 -1.681*smooth(v,6.28,10.986)+.87*smooth(v,11.56,12.85)-.92*smooth(v,13.234,15.96)+.482*smooth(v,16.077,16.951)+.63*smooth(v,18.757,20.21)
 -.91*smooth(v,20.45,22.646)+.35*smooth(v,22.936,23.481)-.549*smooth(v,23.42,24.52)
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
 // Even a mid-film skip unwinds the current form, without cutting to a different shape.
 if(landing&&lastShape&&u<.64){
   const m=smooth(u,0,.64)
   for(const key of ['gather','work','letter','alert','clock','wind','angle','hands','flight','funnel','rise'])data[key]=mix(lastShape[key],data[key],m)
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
 else if(reliefs)reliefs.forEach((el,i)=>{alpha(el,i?0:1);if(!i)place(el,0,0,1+impulse*.35,wind*25+(quiet?0:3*sin(phase*.77)))})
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
 const handoff=!quick&&!quiet&&(mode==='end'||moment>25.05)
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

 skip.hidden=mode!=='story'||t>=25.2
 $('#next-wrap').hidden=!quiet||mode!=='story'
 const push=.025*smooth(t,2,5)-.021*smooth(t,11,13.7)+.016*smooth(t,18,22)-.02*smooth(t,24,27.7)
 const drift=quiet?0:sin(elapsed*.42)*.012
 if(!economise)room.style.transform='scale('+(1.033+push+drift)+') translateX('+(-push*24)+'%)'
 if(t!==drawn||age<1.3||mode==='story'&&!quiet){
 const crosses=(a,b)=>drawn===-1||t<a&&drawn>=a||t>b&&drawn<=b||t>=a&&t<=b
 if(crosses(0,.46))intro(t)
 titles(t);counts(t)
 if(t<6.56||t>=15.85&&t<24.82||drawn===-1||drawn<=6.56||drawn>=15.85&&drawn<=24.82||drawn>t)sales(t)
 if(crosses(5.84,13.05))email(t)
 if(crosses(12.6,16.78))buyer(t)
 if(crosses(23.93,27.8))finish(t)
 streak(t)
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
 moment=Math.min(endTime,moment+dt*(1-.17*smooth(moment,16.5,17.3)*(1-smooth(moment,21.7,22.7))))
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
 const after=seconds-39
 moment=endTime
 if(changed){
   mode='trust'
   let [x,y,w,angle]=track(endTime)
   const front=[bodyX+x,y,w,angle]
   const arriving=id==='choices'&&!!holder.querySelector('.pool')
   if(arriving){
      age=33;phase=origin+tempo(endTime)+(29-endTime)*1.12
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
 phase=origin+tempo(endTime)+(29-endTime)*1.12+after*.72+.085*sin(after*.8)
 if(id==='saving')breath=1-Math.exp(-local*7.4)
 if(id==='saved')breath=Math.exp(-local*9)
 render(0)
}

startGlass()
function launch(){
 layout()
 phase=3.6
 ready=true
 if(reel){world.classList.add('ready');reel.start(reviewFrame);return}
 render(0)
 world.classList.add('ready')
 if(['#choices','#progressor','#exchange','#postcode','#exchange-postcode','#start','#start-postcode','#memo'].includes(window.startView))enterTrust(true)
 else if(window.startView==='#handover'){
  if(quiet)end(true)
  else {begin();moment=22.18;phase=origin+tempo(moment)}
 }
 wake()
}
Promise.race([document.fonts.ready,new Promise(res=>setTimeout(res,1100))]).then(launch)
document.fonts.ready.then(layout)
})()
