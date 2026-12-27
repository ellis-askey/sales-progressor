/* The counterparts · two signed copies, carried by one continuous surface.
   Everything here is drawn at display resolution. No video, remote art or lookup. */
;(()=>{
'use strict'
const {cos,sin,PI,abs,pow,min,max,exp,hypot}=Math
const cut=x=>min(1,max(0,x)),mix=(a,b,k)=>a+(b-a)*k
const ease=(t,a,b)=>{const u=cut((t-a)/(b-a));return u*u*(3-2*u)}
const bump=(t,c,w)=>exp(-(((t-c)/w)**2))
const r=x=>Math.round(x*1000)/1000
const repeat=(n,f)=>Array.from({length:n},(_,i)=>f(i)).join('')
const pen=[
'M19 167C22 159 34 143 37 145S35 170 32 169C31 168 33 159 36 157Q39 155 21 161C18 162 27 163 40 158C50 155 56 143 52 145C47 147 40 163 44 164C48 164 55 155 52 155C48 155 45 169 58 158L65 164M58 164L64 154M66 151Q81 143 92 145M81 143L72 163Q68 171 80 160C85 154 88 154 85 157C82 160 79 165 83 163L90 157Q82 168 95 160L100 158M32 172Q54 165 81 166',
'M20 160C32 163 47 143 38 145C32 146 17 157 26 158C54 160 31 173 23 168Q18 165 46 159C47 161 40 165 41 161Q50 151 48 159Q44 166 53 158L51 164C60 151 55 168 62 158Q65 165 70 156M65 152C73 149 79 140 78 146L68 167C75 158 87 145 86 149L82 161Q103 134 99 148C88 176 89 160 102 157M19 172Q43 167 87 167'
]
// Signed counterparts of the same sale. The window aligns across the joint
// before each side takes its own copy away. The address never leaves the shot.
function pane(i){
 return `<div class="folio ${i?'amber':'periwinkle'}">
   <div class="paper-shadow"></div>
   <div class="thickness"></div>
   <div class="polished">
     <span class="paper-fold"></span>
     <span class="sheet-title">Contract</span>
     <span class="copy-for">${i?'Seller':'Buyer'}’s copy</span>
     <div class="plot"><img alt="" draggable="false" src="/welcome/house-a.jpg"/></div>
     <span class="sheet-street">14 Rose Lane</span>
     <span class="autograph">${i?'Sam Morgan':'Alex Taylor'}</span>
     <div class="emboss">
       <svg viewBox="0 0 32 32" fill="none" stroke="currentColor">
         <circle cx="16" cy="16" r="13.8" stroke-dasharray=".65 1.15" stroke-width="1.72" opacity=".6"/>
         <circle cx="16" cy="16" r="11.6" stroke-width=".65" opacity=".66"/>
         <path d="M10.5 16l3.65 3.7 7.5-8" stroke-linecap="round" stroke-linejoin="round" stroke-width="2"/>
       </svg>
     </div>
     <div class="facet"></div><div class="transmitted"></div>
   </div>
   <div class="rim"></div><div class="pressure"></div></div>`
}

// Small cubic camera curves. Times are seconds from the actual save response.
// At the meeting point the two 152-unit leaves share a single polished edge.
const splines=[
 // time, distance from axis, lift, depth, roll, yaw, pitch, size
 [1.92,0,2,-55,60,83,32,.12],
 [2.32,24,-6,-16,31,66,14,.5],
 [2.74,76,-11,14,13,21,-4,.91],
 [3.08,93,-6,8,6,10,-1,.963],
 [3.56,84,-3,2,3,5,-1,.989],
 [3.84,76,0,0,0,0,0,1],
 [4.13,76,0,0,0,0,0,1],
 [4.32,83,-3,0,3,9,1,.986],
 [4.59,57,8,-45,12,23,9,.955],
 [4.88,-2,23,-92,7,33,14,.923],
 [5.14,-62,10,-60,-3,15,4,.933],
 [5.38,-83,-3,-14,-9,-1,-5,.965],
 [5.76,-77,-5,4,-5.4,-6,-3,.965],
 [6.96,-75,-6,9,-5.9,-7,-2,.961],
 [7.19,-79,-14,12,-11,-7,-5,.962],
 [7.56,-37,-3,-24,-37,-57,15,.63],
 [7.89,0,0,-55,-82,-85,31,.115]
]
function curve(t,k){
 let j=0
 while(j<splines.length-2&&splines[j+1][0]<t)j++
 const a=splines[j],b=splines[j+1],p=splines[max(j-1,0)],q=splines[min(j+2,splines.length-1)]
 const d=b[0]-a[0],u=cut((t-a[0])/d),d0=(a[k]-p[k])/(a[0]-p[0]||1),d1=(b[k]-a[k])/d,d2=(q[k]-b[k])/(q[0]-b[0]||1)
 const tangent=(a,b)=>a*b>0?2*a*b/(a+b):0
 return a[k]+(b[k]-a[k])*u*u*(3-2*u)+d*u*(1-u)*((1-u)*tangent(d0,d1)-u*tangent(d1,d2))
}
const show=(el,k)=>{
 el.style.opacity=r(k)
 let gone=k<.001
 if(gone!==el.hiddenFromStage){el.hiddenFromStage=gone;el.style.visibility=gone?'hidden':'visible'}
}
function visit(el,k,out=0,dist=14){
 show(el,k*(1-out))
 el.style.transform='translateY('+r((1-k)*dist-out*9)+'px)'
}
// Measure each lift of the pen once so playback and scrubbing take the same path.
function printer(f,i){
 const well=f.querySelector('.polished'),press=well.querySelector('.emboss')
 const strokes=document.createElementNS('http://www.w3.org/2000/svg','svg')
 strokes.setAttribute('class','ink')
 strokes.setAttribute('viewBox','0 0 152 200')
 well.append(strokes)
 const dot=document.createElement('i')
 dot.className='penlight';well.append(dot)
 let total=0
 const paths=pen[i].split('M').filter(Boolean).map(part=>{
  const p=document.createElementNS(strokes.namespaceURI,'path')
  p.setAttribute('d','M'+part)
  strokes.append(p)
  const length=p.getTotalLength(),start=total
  total+=length+5
  p.style.strokeDasharray=String(length+1)+' '+String(length+1)
  p.style.strokeDashoffset=String(length+1)
  return {p,length,start}
 })
 let old=-1
 function sign(progress){
   if(old===progress)return
   old=progress
   const dist=progress*total
   let active=false
   for(const {p,start,length} of paths){
     const k=cut((dist-start)/length)
     p.style.opacity=k>0?1:0
     p.style.strokeDashoffset=r((length+1)*(1-k))
     if(k>0&&k<1){
       const pos=p.getPointAtLength(k*length)
       dot.style.transform='translate3d('+r(pos.x)+'px,'+r(pos.y)+'px,0)'
       active=true
     }
   }
   dot.style.opacity=active?'1':'0'
 }
 return {sign,press}
}

function makeArt(root){
 root.innerHTML=`<div class="theatre"><div class="reflection"></div>
  <svg aria-hidden="true" class="filaments" viewBox="-190 -137 380 274" fill="none">
    <defs>
    <linearGradient id="silk" x1="0" y1="0" x2="1" y2="0"><stop stop-color="#769efa"/><stop offset=".39" stop-color="#c2eaff"/><stop offset=".5" stop-color="#fff"/><stop offset=".64" stop-color="#ffdfbe"/><stop offset="1" stop-color="#ff8458"/></linearGradient>
    </defs>
    ${repeat(2,i=>'<g class="thread"><path stroke="url(#silk)" stroke-opacity=".5"/><path stroke="url(#silk)"/><path stroke="white"/></g>')}
  </svg>
  <div class="copies">${pane(0)}${pane(1)}</div>
  <div class="joint"></div><div class="caustic"></div>
 </div>`
 const plane=root.firstElementChild,reflection=plane.querySelector('.reflection'),join=plane.querySelector('.joint'),light=plane.querySelector('.caustic')
 const items=Array.from(plane.querySelectorAll('.folio'),(f,i)=>({
   f,i,s:i?1:-1,page:printer(f,i),rim:f.querySelector('.rim'),plot:f.querySelector('.plot'),photo:f.querySelector('.plot img'),press:f.querySelector('.pressure'),
   spec:f.querySelector('.facet'),cast:f.querySelector('.transmitted'),thick:f.querySelector('.thickness'),
   strands:Array.from(plane.querySelectorAll('.thread')[i].children)
 }))
 let ended=false
 return function paint(t,k){
  if(t<1.88||t>7.94){if(!ended)show(plane,0);ended=true;return}
  ended=false
  const s=(a,b)=>ease(t,a,b),pop=(p,w)=>bump(t,p,w)
  const key=s(3.625,3.89)*(1-s(4.11,4.36)),cross=s(4.31,5.51)
  const reveal=s(1.91,2.405)*(1-s(7.51,7.9)),spark=pop(3.883,.135)
  show(plane,reveal)
  // Preserve small type and handwriting when a desktop magnifies each leaf.
  const detail=devicePixelRatio<1.55&&k>1.04&&CSS.supports('zoom','2')?2:1
  if(plane.style.zoom!==String(detail))plane.style.zoom=String(detail)
  plane.style.transform='scale('+(k/detail)+')'
  const lift=s(2.26,3)*(1-s(7.22,7.68)),mid=pop(4.88,.39)
  show(reflection,lift*(1-.68*mid))
  reflection.style.transform='translateY('+r(11*mid)+'px) scaleX('+r((.33+.67*lift)*(1-2*cross))+')'
  show(join,key*.68)
  join.style.transform='scaleY('+r(1.015*s(3.68,3.97))+')'
  show(light,.24*spark+.25*pop(7.62,.185))
  light.style.transform='scale('+r(.15+1.45*s(3.68,4.17)-s(7.24,7.78))+')'
  for(const {f,i,s:dir,page,rim,plot,photo,spec,press,cast,thick,strands} of items){
    const die=page.press
    const time=t-i*.102*(1-s(2.45,3.62))+i*.077*s(7.19,7.62),at=curve.bind(null,time)
    const impact=3.923+i*.139, pressure=pop(impact,.069)
    const x=dir*at(1),y=dir*at(2)+pressure*1.45,z=-dir*at(3)-pressure*3.5
    const rot=dir*at(4),yaw=dir*at(5),pitch=-dir*at(6)+pressure*.9,mag=at(7)
    f.style.transform='translate3d('+r(x)+'px,'+r(y)+'px,'+r(z)+'px) rotateZ('+r(rot)+'deg) rotateY('+r(yaw)+'deg) rotateX('+r(pitch)+'deg) scale('+r(mag)+')'
    thick.style.transform='translate('+r(-.64-3.5*sin(yaw*.01745))+'px,'+r(1.85+sin(pitch*.01745))+'px)'
    // Two ink strokes, each picked up at a different moment by the same pen light.
    const a=s(2.705+i*.202,3.64+i*.2)
    page.sign(cut(pow(a,.84)+.011*sin(a*PI*6)))
    const imprint=s(impact-.144,impact)
    die.style.transform='scale('+r(1.28-.28*imprint-.089*pressure+.041*pop(impact+.09,.061))+')'
    die.style.opacity=r(imprint)
    press.style.opacity=r(.47*pop(impact+.045,.084))
    press.style.transform='scale('+r(.2+1.97*s(impact-.045,impact+.215))+')'
    const specular=-126+247*s(2.21+i*.29,3.5+i*.2)-266*s(4.25+i*.217,5.39+i*.28)+258*s(7.07+i*.075,7.84)
    spec.style.transform='translateX('+r(specular)+'%) skewX('+r(-17+yaw*.47)+'deg)'
    rim.style.opacity=r(.33+.49*key+.23*mid)
    // Project the leading, warm copy across the cool copy at the crossing.
    cast.style.opacity=r(i?0:.76*mid)
    cast.style.transform='translate3d('+r(1.9*at(1))+'px,'+r(1.34*at(2))+'px,0) rotate('+r(rot*-1.45)+'deg)'
    // Once registered, the two halves share a single image at the fold.
    const match=1-s(4.115+i*.022,5.198+i*.025)
    const reach=12*match
    plot.style.transform='translateX('+r(-dir*reach/2)+'px) scaleX('+r(1+reach/128)+')'
    plot.style[i?'borderTopLeftRadius':'borderTopRightRadius']=plot.style[i?'borderBottomLeftRadius':'borderBottomRightRadius']=r(6*(1-match))+'px'
    const scale=1+match
    photo.style.transform='translate3d('+r(-dir*70*match*128/(128+reach))+'px,'+r(-1.7*match-1.2*sin(pitch*.055))+'px,0) scale('+r(scale)+','+r(scale*(1+reach/128))+')'
    // Refraction links the two rolled edges to the centre as material separates, then gathers.
    const closing=t>6
    const bridge=closing?pop(7.57,.185):pop(2.35,.235)
    strands[0].parentElement.style.opacity=r(bridge*.65)
    if(bridge>.004){
      const dip=(closing?-1:1)*dir,ax=x+dir*7,ay=y-(closing?17:45)*mag
      const end=closing?129*(1-s(7.13,7.855)):-116*s(1.9,2.88)
      strands.forEach((thread,j)=>{
        const curl=18-j*7
        thread.setAttribute('d','M0 '+r(end)+'C'+r(-dip*curl)+' '+r(end-32)+' '+r(ax*.69+dir*curl)+' '+r(ay+22)+' '+r(ax)+' '+r(ay))
        thread.setAttribute('stroke-width',String([9,3,1.1][j]*bridge))
      })
    }
  }
 }
}
const rect=el=>{const b=el.getBoundingClientRect();return [b.x+b.width*.5,b.y+b.height*.5,b.width]}
// One clock drives the shader, the two physical copies, and the wording.
// Re-use measured anchors until a real scroll or layout change occurs.
window.directExchange=(root,org,fast,completed)=>{
 const $=q=>root.querySelector(q),all=q=>[...root.querySelectorAll(q)]
 const art=makeArt($('.engraving')),ack=$('.ack-copy'),scene=$('.exchange-copy'),entry=$('.first-steps')
 const intro=$('.ack-seat'),slot=$('.engraving'),goal=$('.return-seat'),room=document.getElementById('room')
 const heading=scene.querySelector('.lead'),promise=scene.querySelector('.landing'),rate=scene.querySelector('small')
 let steps=all('.start-in')
 let glide=null,held=null
 let seconds=fast?14:0,stop=false,sizes,visible='',result=null,last=-1
 function mark(name,txt){
  if(name===visible)return
  visible=name;root.dataset.shot=name
  if(txt)document.getElementById('narration').textContent=txt
 }
 let priorView='',reading=null,filing=null
 function measure(){
  const [a,b,w]=rect(intro),[x,y,wide]=rect(slot),[ex,ey,final]=rect(goal)
  const before=sizes
  sizes={x:x-a,y:y-b,k:wide/380,ex:ex-a,ey:ey-b,final,w,height:entry.offsetHeight}
  if(!window.cutReview&&last>=8.43&&before&&held&&(entry.dataset.view!==priorView||sizes.height!==before.height)&&hypot(sizes.ex-before.ex,sizes.ey-before.ey,final-before.final)>1.5){
    glide={from:held,time:0}
  }
  if(entry.dataset.view==='read'){
    const paper=$('.page-cradle').getBoundingClientRect()
    reading={from:window.cutReview?null:reading?.from||held,start:reading?.start??performance.now(),dx:paper.right-a-4,dy:paper.top-b,travel:paper.height,edge:min(paper.width*.285,67),beam:$('.edge-glass'),wash:$('.light-sheet')}
  }else{
    if(priorView==='read'&&glide)glide.fromPage=true
    reading=null
  }
  if(entry.dataset.view==='creating'){
   const [px,py,pw]=rect($('.j-fold')),[sx,sy,sw]=rect($('.j-mark'))
   filing={from:window.cutReview?null:filing?.from||held,start:filing?.start??performance.now(),x:px-a,y:py-b,w:pw,dx:sx-a,dy:sy-b}
  }else filing=null
  priorView=entry.dataset.view
 }
 function close(){
  stop=true;room.style.removeProperty('--daybreak')
 }
 function advance(){if(stop)return;seconds=14;window.glassAlign()}
 function tick(dt,still){
  if(stop)return null
  if(!sizes)measure()
  if(still)seconds=14
  if(!document.getElementById('settings')?.open)seconds+=min(.45,dt)
  const time=window.cutReview
  const t=time?(time.shot.scene==='exchange'?time.local:10):seconds
  const {x,y,k,ex,ey,final,w}=sizes
  if(steps.length&&!steps[0].isConnected)steps=all('.start-in')
  if(time&&t>=8.43&&last<8.43){
    last=t;mark('start');visit(ack,1,1,12);visit(heading,1,1,13);visit(promise,1,1,10);visit(rate,1,1,8);art(10,k)
    room.style.setProperty('--daybreak','1')
    steps.forEach(node=>visit(node,1,0,16))
  }
  if(last>=8.43&&t>=8.43){
    if(filing){
      if(still)return held={dx:0,dy:0,width:0,live:false,opacity:0}
      const t=time?time.local:(performance.now()-filing.start)/1000,f=filing.from||{dx:ex,dy:ey,width:final}
      const {x,y,w,dx:sx,dy:sy}=filing
      const lift=ease(t,0,.524),turn=ease(t,.32,1.104),fold=ease(t,.82,1.167)
      const a=PI*(turn*.797-.684),q=sin(PI*turn),push=sin(PI*lift)
      const px=x+.93*w*cos(a),py=y+.88*w*sin(a)
      const dx=mix(mix(f.dx,px,lift)-28*push,sx,fold),dy=mix(mix(f.dy,py,lift)-34*push,sy,fold)
      const width=mix(mix(f.width,w*.62,lift),27,fold)*(1-.25*q)
      return held={dx,dy,width,live:t<1.38,twist:-13*push+19*q,angle:a+1.56,streak:.3*push+.76*q,energy:.7*q+.27*push,draw:.3*q,light:.86*sin(PI*fold),opacity:1-ease(t,1.035,1.149)}
    }
    if(reading&&!still){
      const t=time?time.local:(performance.now()-reading.start)/1000,j=ease(t,.07,.613),finish=ease(t,2,2.5),turn=sin(PI*j)
      const scan=.32*ease(t,.55,.993)+.325*ease(t,.898,1.437)+.355*ease(t,1.29,1.962)
      const strength=ease(t,.5,.754)*(1-ease(t,1.767,1.994))
      const retreat=ease(t,1.963,2.528)
      reading.beam.style.transform='translateY('+r(scan*reading.travel)+'px) scaleX('+r(.68+.32*strength)+')'
      reading.beam.style.opacity=r(strength)
      reading.wash.style.clipPath='inset(0px 0px '+r(100-100*scan)+'% 0px round 7px)'
      reading.wash.style.opacity=r(strength)
      const dx=mix(reading.from?.dx??ex,reading.dx,j)-turn*12+5*sin(PI*scan)-9*retreat
      const dy=mix(reading.from?.dy??ey,reading.dy,j)+reading.travel*(scan-.065*finish)-21*turn
      const width=mix(reading.from?.width??final,reading.edge,j)*(1-.15*turn+.053*sin(PI*2*scan))
      const wind=sin(PI*scan)
      return held={dx,dy,width,live:t<2.86,twist:12*turn-7*wind,energy:.72*wind,angle:1.57+.8*turn,streak:.61*wind+.42*turn,light:.45*wind,draw:.43*wind}
    }
    if(glide&&!still){
      const f=glide.from,fromPage=glide.fromPage,k=cut((glide.time+=dt)/(fromPage?.575:.465)),q=1-(1-k)**3*(1+2*k),v=sin(PI*q)
      if(k===1)glide=null
      return held={dx:mix(f.dx,ex,q)+(fromPage?64*v:0),dy:mix(f.dy,ey,q)-(fromPage?35*v:0),width:mix(f.width,final,q),live:k<1,twist:8*v,streak:.37*v,angle:1.57,energy:.35*v,light:0,draw:0}
    }
    glide=null
    return held={dx:ex,dy:ey,width:final,live:false}
  }
  last=t
  const s=(a,b)=>ease(t,a,b),pulse=(p,v)=>bump(t,p,v)
  const shrink=s(1.9,2.88),returning=s(7.13,7.995),rest=s(7.66,8.43)
  const fade=s(2.09,2.46),come=s(3.64,4.16),go=s(7.18,7.625)
  visit(ack,s(.125,.49),fade,12)
  visit(heading,come,go,13)
  visit(promise,s(4.985,5.452),go,10)
  visit(rate,s(5.49,5.977),go,8)
  if(t<3.64)mark('saved',ack.querySelector('h1').textContent+' '+ack.querySelector('p').textContent)
  else if(t<7.625)mark('met',heading.textContent+' '+promise.textContent+' '+rate.textContent)
  else mark('start')
  art(t,k)
  room.style.setProperty('--daybreak',r(s(5.98,8.41)))
  steps.forEach((node,i)=>visit(node,s(7.7+.072*i,8.193+.072*i),0,16))
  if(t>=8.43&&!result){result=true;entry.inert=false;completed()}
  // Split from the centre of the presence, draw into the join, follow the seal,
  // then flow back up through the same material as both counterparts close.
  const path=s(3.55,4.355),arc=s(4.29,5.43),thread=sin(PI*arc)
  const comeHome=s(7.13,7.855),rise=s(1.79,2.34)
  const dx=x*rise+k*(-11*pulse(2.27,.197)+7*pulse(2.65,.227)+thread*(39-79*arc)-9*pulse(7.542,.156))
  const dy=y*rise+k*(-116*shrink+245*path+12*thread-129*comeHome)
  const energy=pulse(2.15,.3)+pulse(3.85,.25)+.65*thread+.58*pulse(7.47,.32)
  const small=83-24*pulse(3.88,.24)+7*s(5.415,6.02)
  const width=mix(w*(1+.073*pulse(1.981,.163)),small*k,shrink)
  const strength=mix(width,final,returning)
  const streak=.63*pulse(2.225,.23)+1.07*pulse(3.894,.3)+.58*thread+.84*pulse(7.54,.25)
  return held={dx:mix(dx,ex,rest),dy:mix(dy,ey,rest),width:strength*(1+.046*pulse(8,.16)),live:t<8.43,
    energy,streak,angle:1.56+1.37*thread-3.13*s(6.73,7.4),twist:-24*pulse(2.2,.284)+12*pulse(2.613,.3)+16*sin(arc*2*PI)+21*pulse(7.66,.278),
    draw:.44*shrink*(1-returning),light:pulse(3.89,.155)+.72*pulse(7.585,.25),
    shadow:1-s(2.04,2.49)+s(7.66,8.03),opacity:1-.15*pulse(3.914,.17)}
 }
 return {tick,measure,close,advance}
}
})()
