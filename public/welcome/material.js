// The glass is a torus. Three adjoining bands of that same surface follow
// closed centre lines. Each sample stores a point and its outward half-width.
// The return side of a short stroke runs back to its start, like a hairpin.
function welcomeContours(){
 const steps=128, stride=steps*4, paths=new Float32Array(stride*3)
 const {cos,sin,PI,hypot}=Math
 const limit=x=>Math.max(0,Math.min(1,x))
 const ease=x=>(x=limit(x),x*x*(3-2*x))
 const X=[],Y=[]
 for(let i=0;i<steps;i++){
   X.push(cos(i*2*PI/steps));Y.push(sin(i*2*PI/steps))
 }
 // Fit the final shapes by arc, with extra samples at the corners. Positive Y is up.
 function envelope(i){
   const n=Math.min(i,steps-i),s=Math.min(n,64-n)
   let x,y
   if(s<9){x=.42;y=.20*s/9}
   else if(s<16){
     const a=(s-9)*PI/14
     x=.32+.10*cos(a);y=.20+.10*sin(a)
   }else{x=.32*(32-s)/16;y=.30}
   return [n>32?-x:x,i>64?-y:y]
 }
 function bell(i){
   const k=i>32&&i<96?64-i:i>96?i-128:i
   if(i===96)return [0,-.22]
   const x=i>32&&i<96?-1:1
   if(k>=0)return [.25*x*cos(k*PI/64),.32*sin(k*PI/64)]
   if(k>=-11){
     const t=-k/11
     return [x*(.25+.074*t*t),-.167*t]
   }
   if(k>=-19){
     const t=(-k-11)/8
     return [x*(.324+.018*sin(PI*t)-.032*t*t),-.167-.053*t*(2-t)]
   }
   return [x*.292*(k+32)/13,-.22]
 }
 const templates=[envelope,i=>[.38*X[i],.38*Y[i]],bell].map(fn=>X.map((_,i)=>fn(i)))
 function outline(template,angle,turn){
   const c=cos(angle),s=sin(angle)
   for(let i=0;i<steps;i++){
     const [x,y]=template[i]
     const j=4*i
     paths[j]=c*x-s*(y-turn)
     paths[j+1]=s*x+c*(y-turn)+turn
   }
   for(let j=0;j<stride;j+=4){
     const a=(j+stride-4)%stride,b=(j+4)%stride
     const x=paths[b]-paths[a],y=paths[a+1]-paths[b+1],r=.0185/hypot(x,y)
     paths[j+2]=y*r;paths[j+3]=x*r
   }
 }
 // Flatten a loop along a segment, curling both ends into circular caps.
 function stroke(band,x,y,x2,y2,bend=0){
   const dx=x2-x,dy=y2-y,l=hypot(dx,dy),ax=dx/l,ay=dy/l
   for(let i=0;i<steps;i++){
     const j=band*stride+4*i
     const along=X[i]*ax+Y[i]*ay
     const side=Y[i]*ax-X[i]*ay
     const k=limit(.5+.53*along)
     const cap=Math.sign(along)*Math.max(0,1-Math.abs(side)*3)
     const across=Math.sign(side)*Math.sqrt(1-cap*cap)
     const slope=bend*4*(1-2*k)/l
     const n=1/hypot(1,slope),tx=n*(ax-ay*slope),ty=n*(ay+ax*slope)
     const nx=tx*cap-ty*across,ny=ty*cap+tx*across
     const bow=4*bend*k*(1-k)
     paths[j]=x+dx*k-ay*bow+.008*nx
     paths[j+1]=y+dy*k+ax*bow+.008*ny
     paths[j+2]=.0105*nx;paths[j+3]=.0105*ny
   }
 }
 function update({letter,clock,alert,hands,fold,swing,clapper}){
   const amount=letter+clock+alert
   if(!amount)return 0
   const peel=ease((amount-.555)/.395)
   if(letter){
     outline(templates[0],0,0)
     // Both seams hinge on the same two points of the rounded rim.
     const shoulder=.27,tip=shoulder+.35*fold*peel
     stroke(1,-.39,shoulder,0,tip)
     stroke(2,0,tip,.39,shoulder)
   }else if(clock){
     outline(templates[1],0,0)
     // Pin both hands to twelve first, then seat the pivot and release
     // the ends. Retract via the nearest angle, without rewinding the days.
     const hub=.346*(1-ease((amount-.51)/.28))
     const open=ease((amount-.66)/.31)
     const hour=(PI/4+hands/12)*open
     const minute=hands-(1-open)*Math.atan2(sin(hands),cos(hands))
     const h=.38-.222*open,m=.38-.129*open
     stroke(1,0,hub,h*sin(hour),h*cos(hour))
     stroke(2,0,hub,m*sin(minute),m*cos(minute))
   }else{
     outline(templates[2],swing,.3)
     const reach=.52+.11*peel
     const x=reach*sin(clapper),y=.30-reach*cos(clapper)
     const dx=.084*cos(clapper),dy=.084*sin(clapper)
     stroke(1,x-dx,y-dy,x+dx,y+dy,-.046*peel)
     stroke(2,x-dx,y-dy,x+dx,y+dy,-.046*peel)
   }
   return amount
 }
 return {steps,stride,paths,update}
}

window.makeCurrent=function(cv){
const loom=welcomeContours()
const common=`#version 300 es
precision highp float;
uniform float t,day,lum;
uniform vec3 mat,pose,skin;
uniform vec4 modes,touch;
uniform vec2 tilt;
// actions.x drives a travelling compression, w delivery.
uniform vec4 actions;
// reach.xy points along the impulse in world space, z draws the membrane, w is a returning wave.
uniform vec4 reach;
uniform vec2 contact; // distance to the pressed surface, contact weight
uniform vec4 response; // text advance, seal, confirmation, held breath

uniform highp int passType;
const float PI=3.14159265;
const float T=6.2831853;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float sq(float x){return x*x;}
float g(float x,float k){return exp(-x*x*k);}
`
const vert=common+`
layout(location=0) in vec3 samplePoint;
uniform highp sampler2D contours;
uniform vec2 unwind;
out vec3 pos,norm,local;
out vec4 ink;
flat out float accent;

// The lookup holds geometry, not image data. Both the fine fibres and the
// refractive skin use these coordinates, including the normals on the way in.
vec4 guide(float u,int band){
 int size=textureSize(contours,0).x;
 float x=fract(u)*float(size);
 int i=int(x)%size;
 return mix(texelFetch(contours,ivec2(i,band),0),
            texelFetch(contours,ivec2((i+1)%size,band),0),fract(x));
}
vec3 form(vec2 uv, float shell, vec3 p){
 float amount=pose.x;
 int band=int(samplePoint.z);
 // Keep the nearest winding as the sculpture turns face on.
 float u=uv.x;
 if(cos(unwind.x)<0.)u=.5-u;
 if(cos(unwind.y)<0.)u+=.5;
 float a=u*T;
 float start=band==0?0.:band==1?.625:.8125;
 float span=band==0?.625:.1875;
 float v=(uv.y-start)*T/span;
 float stagger=.048*sin(a+.63)+.029*cos(2.*a-.72)+.024*(1.-shell);
 float roll=smoothstep(.015+stagger,.61+stagger,amount);
 float fold=smoothstep(.31+stagger,.935,amount);
 float seam=sin(fold*PI);
 // The two inner ribbons are nested against the rim before separating.
 float pull=band==0?0.:smoothstep(.28+.6*stagger,.635,amount);
 vec4 edge=guide(u,0);
 vec4 line=mix(edge,guide(u,band),pull);
 float loose=(1.-fold)*(1.-pull);
 float thick=loose*(.14+.022*sin(2.*a+2.*v+t)+.017*cos(3.*a-t));
 float ripple=sin(2.*a+t+v)*.066+cos(3.*a+v-t*.72)*.034;
 // Periodic in both directions, even halfway through untwisting the loop.
 float coil=v+loose*(.8*sin(2.*a+t)+.42*sin(3.*a+v+t));
 float depth=.17*loose;
 vec2 n=edge.zw/.0185;
 vec2 plane=line.xy*(1.+.16*(1.-fold))+loose*n*ripple;
 plane+=line.zw*cos(coil)+thick*n*cos(coil)*(.68+.32*shell);
 // A small travelling crest carries the folds through the last turn.
 plane+=n*seam*.016*cos(a*3.-5.*fold)*(1.-pull);
 float z=(.018+depth)*sin(coil)+depth*sin(2.*a+t);
 z+=float(band)*(.016+.056*seam)*pull;
 vec3 q=vec3(plane,z);
 q.xy=rot(loose*(.16*sin(a*2.+t)+.38*z))*q.xy;
 q.yz=rot(.44*(1.-fold)*cos(t*.6))*q.yz;
 return mix(p,q,roll);
}

vec3 field(vec2 uv,float shell,out vec3 mark){
 float j=uv.y*T,a=uv.x*T;
 float glass=mat.x,silk=mat.y,skinny=mat.z;
 float u=t*.78-shell*(.04+.21*skinny);
 float work=modes.y,collect=modes.x;
 float funnel=actions.x;
 float march=5.5*funnel*(1.-shell)+2.*a-u*1.74+.65*sin(3.*a+u*.72);
 float wave=.5+.5*sin(march);
 float phase=a*3.+u+.48*sin(2.*a-u);

 float q=j+1.82*collect*funnel*(1.25-shell)+2.*a+u+.6*sin(phase-a)+.5*work*sin(march*2.);
 float twist=q+.44*(1.-.55*glass)*sin(j*2.+3.*a+u*1.36);
 float fold=sin(phase+.31*sin(j))*(1.-.58*collect);
 float width=.205+.06*sin(2.*a+u)+.038*sin(a*5.-u*1.3)+.028*glass;
 float r=.394+.109*fold*(1.-.34*glass)+.048*sin(2.*a-u+.67*sin(j));
 float strength=(.79+.21*shell)+.048*glass;
 float ribbon=(.048+.11*silk+.052*skinny)*(1.-shell);
 float swell=.036*shell+skinny*(.084*wave*wave+.023*sin(5.*a-u*2.));
 float radius=r+strength*(width+swell)*cos(twist)+ribbon*sin(3.*j-2.*a+u)*sin(a+u);
 float z=.204*sin(phase+.47+.49*sin(j))+.11*cos(2.*a-u)+(.243+swell)*sin(q+.3*sin(j+march));
 vec3 p=vec3(radius*cos(a),radius*sin(a),z);
 p.xz=rot(.32*sin(u*.74)+.22*sin(2.*a-u)+.19*cos(j+march)*silk)*p.xz;
 p.xy=rot(.63*p.z+.22*sin(a*2.+u)+.21*silk*sin(q))*p.xy;
 p.yz=rot(.68*sin(u*.83)+.38*cos(u*.49))*p.yz;
 // Unwind to the nearest face of the torus before tightening its rim.
 float align=1.-smoothstep(.0,.56,pose.x);
 p.xz=rot(unwind.x+(.82*u+.31*sin(1.34*u)-unwind.x)*align)*p.xz;
 p.xy=rot(unwind.y+(-u*.44+.22*cos(u)-unwind.y)*align)*p.xy;
 // A draw towards one pole. The front strand winds up, the outer skin arrives later.
 float l=a+u*.65-.45*shell;
 float drag=smoothstep(.0,.65,funnel-.12*shell+.13*sin(l*2.));
 float lat=j+2.*a+.3*sin(a-u)+.44*drag*sin(3.*l+u);
 float wrap=a+3.7*drag+.54*sin(lat+1.2*l)*sin(l);
 float knot=.281+.294*cos(lat)+.053*cos(l*3.+u)*cos(lat)+.041*sin(2.*lat+u*.87-l);
 wrap+=.63*sin(wrap*2.+.56*u+.81*sin(lat))*(1.-.51*shell);
 vec3 pearl=vec3(knot*cos(wrap),knot*sin(wrap),.405*sin(lat)+.072*cos(wrap*2.-u));
 pearl.xy=rot(.88*pearl.z+.32*sin(u+l*2.))*pearl.xy;
 pearl.xy*=1.-.26*pearl.z;
 pearl.y+=.11*sin(5.*pearl.x-2.*pearl.z+u*.88);
 pearl.yz=rot(.78+1.07*drag)*pearl.yz;
 pearl.zx=rot(1.1*funnel)*pearl.zx;
 pearl.xy+=vec2(.16,-.15)*(1.-drag);
 p.xy=rot(collect*(p.z*1.9+1.6*drag))*p.xy;
 float pull=smoothstep(.08,.99,collect*(1.19-.19*shell)+.11*collect*sin(l));
 p=mix(p,pearl*(.91+.095*shell+.11*sin(l+u)),pull);
 p.xy+=vec2(.21,-.2)*collect*(1.-drag)*g(length(p.xy)-.35,13.);
 vec3 weave=vec3(.65*sin(a)+.126*cos(q),.28*sin(2.*a)+.154*sin(q),.37*cos(a)+.13*cos(q+a));
 weave.yz=rot(.67*sin(1.12*u))*weave.yz;
 weave.xy=rot(.33*sin(u)+.2*sin(2.*u)*weave.z)*weave.xy;
 p=mix(p,weave,work*.88);
 mark=p;
 float wind=pose.z;
 p.xy=rot(wind*(2.4*p.y+.74*p.z)+modes.w)*p.xy;
 p.xz=rot(wind*1.36)*p.xz;
 p*=1.-.18*abs(wind);
 // Peel a fine thread off the leading edge on the way to the portal.
 p.xy=rot(actions.w*.45)*p.xy;
 p.y*=1.+.38*actions.w;
 p.x*=1.-.38*actions.w;
 p.x+=actions.w*.22*sin(p.y*3.);
 // Retain the material at the anchor, even while the leading film stretches away.
 if(reach.z+reach.w>.001){
   vec2 axis=reach.xy;
   float side=dot(p.xy,axis);
   float edge=dot(p.xy,vec2(-axis.y,axis.x));
   float draw=reach.z*(1.-.21*shell);
   float wave=g(side-.26,8.)*cos(3.8*edge+.98*u+.7*shell);
   float spear=smoothstep(-.18,.58,side);
   p.xy+=axis*(draw*(.36*spear+.094*wave-.046));
   p.xy-=draw*.47*(p.xy-side*axis)*spear;
   p.z+=draw*.125*spear*sin(5.3*side+3.*edge-u*.82);
   p.xy=rot(reach.w*.31*sin(3.34*side+1.08*shell+.41*u))*p.xy;
   p.z+=reach.w*.117*wave;
 }
 // Hold the shell stiller than the moving current inside a pending action.
 float inhale=response.w;
 p.xy=rot(inhale*(.115+.31*(1.-shell))*sin(p.z*3.+t*2.5))*p.xy;
 p.z+=inhale*.052*(1.-shell)*sin(3.*a+j+u*2.17);
 p.xz=rot(tilt.x)*p.xz;p.yz=rot(tilt.y)*p.yz;
 vec3 finger=mix(touch.xyz,skin,shell);
 float d=length(finger.xy-p.xy);
 float press=g(d,4.3)*finger.z;
 p.xy+=press*.53*(finger.xy-p.xy);
 p.z+=press*.26;
 p*=1.+.053*touch.w*sin(10.*d-4.*t);
 p*=1.025;
 if(pose.x>0.)p=form(uv,shell,p);
 if(contact.y>0.){
   // Flatten the leading folds against the actual edge. Leave the back
   // of the glass free to keep turning while the surface pushes back.
   float d=dot(p.xy,reach.xy);
   float lateral=dot(p.xy,vec2(-reach.y,reach.x));
   float limit=clamp(contact.x,.22,.91)*(1.-.145*p.z)-.22*lateral*lateral;
   float front=smoothstep(-.04,.42,d);
   float tip=min(limit,mix(d,min(limit,d+.18),front));
   p.xy+=reach.xy*(tip-d)*contact.y;
 }
 return p;
}
void main(){
 if(passType==3){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);return;}
 vec2 coord=samplePoint.xy;
 accent=samplePoint.z==2.&&pose.y==0.?1.:0.;
 // Once wound, the flattened stroke no longer needs the two extra
 // surface samples for refraction normals.
 if(pose.x>=.94){
   pos=form(coord,1.,vec3(0.));
   gl_Position=vec4(pos.xy,-pos.z*.52,1.);
   return;
 }
 vec3 aux;
 if(passType==1){
 pos=field(coord,0.,local);
 float a=coord.x*T,j=coord.y*T;
 float dice=fract(sin(coord.y*1478.)*3431.);
 float heat=.5+.5*sin(2.*a+j*.76+t*.83+.48*sin(3.*a-t));
 vec3 tint=mix(vec3(.19,.38,1.),vec3(1.,.23,.068),smoothstep(.25,.72,heat));
 tint=mix(tint,vec3(1.,.83,.54),smoothstep(.68,.96,heat));
 tint=mix(tint,vec3(1.,.37,.16),.15*modes.z);
 tint=mix(tint,vec3(.37,1.,.776),.43*response.z);
 float flash=.83*modes.x*g(cos(a+j+2.*t),11.)+pow(max(0.,cos(2.*a+.4*j-t*2.42)),18.);
 ink=vec4(tint,(1.-smoothstep(.42,.79,pose.x))*lum*(.027+.076*pow(dice,6.)+.055*flash)*(1.+.62*pos.z)*(.84+.77*mat.y+.49*mat.z));
 }else{
 pos=field(coord,1.,local);vec2 h=vec2(.00094,0.);
 vec3 dx=field(coord+h,1.,aux)-pos,dy=field(coord+h.yx,1.,aux)-pos;
 norm=normalize(cross(dx,dy)+vec3(0.,0.,1.e-10));
 }
 float w=1.-pos.z*.145*(1.-smoothstep(.68,.94,pose.x));
 float size=length(pos.xy)/w;
 if(size>.8)pos.xy*=(.8+.16*(1.-exp(-6.25*(size-.8))))/size;
 gl_Position=vec4(pos.xy,-pos.z*.52,w);
}
`

const frag=common+`
in vec3 pos,norm,local;
in vec4 ink;
flat in float accent;
uniform vec2 resolution;
uniform sampler2D strands;
out vec4 colour;
float streak(vec3 r,vec3 d,float k){return g(dot(r,normalize(d)),k);}
void main(){
 if(passType==1){colour=ink;return;}
 vec2 uv=gl_FragCoord.xy/resolution;
 vec4 core=texture(strands,uv);
 if(passType==3){colour=vec4(core.rgb,max(core.a,max(core.r,max(core.g,core.b))));return;}
 // Change the optical properties of the deformed skin itself. At the
 // endpoint it is opaque ink, with exactly the same silhouette and coverage.
 float setInk=smoothstep(.52,.905,pose.x);
 vec3 graphite=mix(vec3(1.,.98,.965),vec3(.145,.137,.141),day);
 vec3 signal=mix(vec3(1.,.475,.325),vec3(.961,.333,.196),day);
 vec3 pigment=mix(graphite,signal,accent);
 if(setInk>=1.){colour=vec4(pigment,1.);return;}
 vec3 n=normalize(norm),v=normalize(vec3(-pos.xy*.145,1.-pos.z*.145));
 if(dot(v,n)<0.)n=-n;
 float cosV=clamp(dot(n,v),0.,1.),rim=sq(1.-cosV);
 vec3 r=reflect(-v,n);
 float glass=mat.x,silk=mat.y,mem=mat.z;
 vec2 offset=-n.xy*(.014+.038*rim)*(.33+.88*glass+.54*mem);
 vec3 caustic=texture(strands,uv+offset).rgb;
 caustic.r=texture(strands,uv+offset*1.12).r;
 caustic.b=texture(strands,uv+offset*.88).b;
 vec3 fibre=mix(core.rgb,caustic,.68-.44*silk);
 vec3 sheen=.69+.31*cos(vec3(.2,2.1,4.2)+6.*cosV+2.5*n.x+1.1*pos.y+t*.24);
 vec3 key=vec3(.84,.91,1.);
 float a=streak(r,vec3(.52,1.,.28),62.)*smoothstep(-.65,.64,-r.x);
 float b=streak(r,vec3(-.69,.16,1.),187.)*max(0.,r.y);
 vec3 light=key*(.24*a+.64*pow(a,9.)+.55*b);
 light+=vec3(1.,.68,.43)*streak(r,vec3(.92,.27,-.52),340.)*max(0.,-r.y)*.91;
 light+=sheen*(rim*.78+pow(max(0.,dot(r,normalize(vec3(1.,1.,.54)))),14.)*.51+.109*pow(max(0.,r.y),3.));
 // Long translucent lamellae within the material.
 vec3 p=pos*2.45;
 float f=p.x*.84+p.y+.46*sin(1.7*p.y-1.4*p.z+t*.83)+.35*sin(2.7*p.x+t*.97)+.36*cos(p.z*3.+p.y*1.8+t);
 float w=sin(2.81*f+t*.83+.58*cos(p.y*2.7+t));
 vec3 veil=mix(vec3(.18,.39,.83),vec3(.95,.345,.168),smoothstep(-.6,.8,w));
 veil=mix(veil,vec3(1.,.79,.59),.61*pow(abs(w),8.));
 float filigree=pow(max(0.,cos(47.*f+t*2.)),8.)*(1.-smoothstep(.03,.19,fwidth(f)));
 veil=mix(veil,vec3(.66,.79,.94),.57*glass);
 light+=key*glass*.24*streak(r,vec3(.4,.86,.28),8.);
 float milk=.13+.29*sq(w)+.18*filigree*(1.-glass)+.27*g(w,80.);
 float k=.93*glass+.16*silk+.67*mem;
 vec3 body=vec3(.022,.031,.078)+veil*milk*k;
 body+=light*(k+.19)+fibre*(1.-.36*glass);
 float alpha=.23+.53*glass+.39*mem;
 body+=modes.x*vec3(.22,.11,.05)*g(.4-length(pos),22.);
 body+=actions.w*vec3(.5,.29,.08);
 float near=dot(pos.xy,reach.xy);
 float catching=g(near-.533,41.);
 vec3 warm=mix(vec3(.89,.64,.39),vec3(.27,.91,.61),response.z);
 body+=warm*reach.z*(.072+.54*catching);
 body+=warm*reach.w*(.084+.233*sq(w));
 body+=response.w*vec3(.155,.154,.212)*g(pos.y-.44*sin(t*4.+2.*pos.x),41.);
 body+=response.x*vec3(.53,.36,.235)*g(pos.x-.71*sin(t*2.37),12.);
 body+=response.y*vec3(.45,.36,.27)*g(1.1*local.y+.13-.574*abs(local.x),54.)*1.12;
 body=mix(body,body*vec3(.8,1.09,1.04)+vec3(.059,.214,.124)*(.52+.65*sq(w)),response.z*.68);
 body+=day*.041;
 // Respect the premultiplied canvas when the specular highlight peaks.
 // WebKit also resamples this texture for the tiny travelling seal.
 vec3 reflected=clamp(body,0.,1.);
 float opacity=clamp(max(alpha+rim*.44,core.a*.95),0.,1.);
 vec4 glassColour=vec4(reflected,max(opacity,max(reflected.r,max(reflected.g,reflected.b))));
 colour=mix(glassColour,vec4(pigment,1.),setInk);
}`


let economy,compact,quality=0,inkDensity=1
let gl=cv.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:true,powerPreference:'high-performance',preserveDrawingBuffer:false})
let prog,fb,tex,curves,meshes=[],loc={}
const clamp=(n,a,b)=>Math.max(a,Math.min(n,b))
function mesh(w,v,threads){
 const data=[],idx=[]
 const split=[0,.625,.8125,1]
 for(let band=0;band<3;band++){
   const span=split[band+1]-split[band],rows=Math.round(v*span)
   for(let y=0;y<=rows;y++){
     for(let x=0;x<=w;x++){
       const i=data.length/3
       data.push(x/w,split[band]+span*y/rows,band)
       if(threads)idx.push(i)
       else if(x<w&&y<rows)idx.push(i,i+1,i+w+1,i+1,i+w+2,i+w+1)
     }
     if(threads)idx.push(4294967295)
   }
 }
 const vao=gl.createVertexArray();gl.bindVertexArray(vao)
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STATIC_DRAW)
 gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,3,gl.FLOAT,false,0,0)
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(idx),gl.STATIC_DRAW)
 return [vao,idx.length]
}
function init(){
 prog=gl.createProgram()
 for(const [kind,src] of [[gl.VERTEX_SHADER,vert],[gl.FRAGMENT_SHADER,frag]]){
 let shader=gl.createShader(kind);gl.shaderSource(shader,src);gl.compileShader(shader)
 if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(shader))
 gl.attachShader(prog,shader)
 }
 gl.linkProgram(prog);if(!gl.getProgramParameter(prog,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(prog))
 gl.useProgram(prog)
 for(const a of ['t','day','lum','mat','pose','skin','modes','touch','tilt','passType','resolution','actions','reach','contact','response','contours','unwind'])loc[a]=gl.getUniformLocation(prog,a)
 meshes=[mesh(156,64,false),mesh(128,310,true)]
 gl.activeTexture(gl.TEXTURE1)
 curves=gl.createTexture()
 gl.bindTexture(gl.TEXTURE_2D,curves)
 gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA32F,loom.steps,3)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST)
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
 gl.uniform1i(loc.contours,1)
 gl.activeTexture(gl.TEXTURE0)
 tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex)
 for(let k of [gl.TEXTURE_MIN_FILTER,gl.TEXTURE_MAG_FILTER])gl.texParameteri(gl.TEXTURE_2D,k,gl.LINEAR)
 for(let k of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,k,gl.CLAMP_TO_EDGE)
 fb=gl.createFramebuffer();gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
 gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,tex,0)
 gl.bindFramebuffer(gl.FRAMEBUFFER,null)
}
function sizeCanvas(k){
 if(cv.width!==k||cv.height!==k){
 cv.width=cv.height=k;gl.bindTexture(gl.TEXTURE_2D,tex);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,k,k,0,gl.RGBA,gl.UNSIGNED_BYTE,null)}
}
function draw(data,control){
 const {t,day,gather,work,alert,letter,wind,angle,funnel,flight,reach,response}=data
 const amount=loom.update(data)
 if(amount){
   gl.activeTexture(gl.TEXTURE1)
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,loom.steps,3,gl.RGBA,gl.FLOAT,loom.paths)
   gl.activeTexture(gl.TEXTURE0)
 }
 const phase=amount?data.axis*.78:0
 const halfTurn=x=>Math.round(x/Math.PI)*Math.PI
 gl.uniform2f(loc.unwind,halfTurn(.82*phase),halfTurn(-.44*phase))
 const {sx,sy,sh,x,y,h,pulse,turn,pitch}=control
 gl.uniform4f(loc.actions,funnel,0,0,flight)
 gl.uniform2f(loc.contact,data.stop||0,data.contactWeight||0)
 gl.uniform4f(loc.reach,...reach);gl.uniform4f(loc.response,...response)
 let [vao,count]=meshes[1]
 gl.viewport(0,0,cv.width,cv.height);gl.bindVertexArray(vao)
 gl.uniform2f(loc.resolution,cv.width,cv.height)
 gl.uniform1f(loc.t,t);gl.uniform1f(loc.lum,cv.width*inkDensity/794)
 gl.uniform1f(loc.day,+day)
 gl.uniform3f(loc.mat,0,0,1)
 gl.uniform3f(loc.pose,amount,letter,wind)
 gl.uniform4f(loc.modes,gather,work,alert,angle)
 gl.uniform3f(loc.skin,sx,sy,sh)
 gl.uniform4f(loc.touch,x,y,h,pulse)
 gl.uniform2f(loc.tilt,turn,pitch)
 gl.disable(gl.DEPTH_TEST);gl.bindTexture(gl.TEXTURE_2D,null);gl.bindFramebuffer(gl.FRAMEBUFFER,fb)
 gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT)
 if(amount<.79){
 gl.enable(gl.BLEND);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE,gl.ONE,gl.ONE)
 gl.uniform1i(loc.passType,1);gl.drawElements(gl.LINE_STRIP,count,gl.UNSIGNED_INT,0)
 gl.disable(gl.BLEND)
 }
 gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.bindTexture(gl.TEXTURE_2D,tex)
 gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
 if(amount<.79){gl.uniform1i(loc.passType,3);gl.drawArrays(gl.TRIANGLES,0,3)}
 gl.enable(gl.DEPTH_TEST);gl.bindVertexArray(meshes[0][0]);gl.uniform1i(loc.passType,0)
 gl.drawElements(gl.TRIANGLES,meshes[0][1],gl.UNSIGNED_INT,0)
}

 if(!gl)return null
 init()
 // Keep the live surface stable. Some WebKit compositors lose the texture on resize.
 sizeCanvas(Math.round(Math.min(768,358*Math.min(2.15,devicePixelRatio*1.38))))
 economy=[mesh(105,46,false),mesh(92,190,true)]
 compact=[mesh(78,33,false),mesh(72,112,true)]
 if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)return null
 return {draw,reduce(heavy){
 const level=heavy?2:1
 if(quality>=level)return
 quality=level
 meshes=heavy?compact:economy
 inkDensity=heavy?2.08:1.49
 }}
}

// Canvas 2D keeps the same paths on machines without WebGL and during a
// context loss. Translucent loops share a centre line once the fold settles.
window.makeWelcomeCloth=function(canvas){
 const ctx=canvas.getContext('2d'),loom=welcomeContours()
 const size=Math.round(356*Math.min(2,devicePixelRatio))
 canvas.width=canvas.height=size
 const {cos,sin,PI}=Math
 const ease=x=>{x=Math.max(0,Math.min(1,x));return x*x*(3-2*x)}
 const mix=(a,b,u)=>a+(b-a)*u
 ctx.setTransform(size/2,0,0,-size/2,size/2,size/2)
 ctx.lineJoin='round'
 const pigment=(tone,ink,u)=>'rgb('+tone.map((n,i)=>Math.round(mix(n,ink[i],u))).join(',')+')'
 function draw(data){
   const {t,day,letter,gather,work,reach,wind}=data
   const amount=loom.update(data),{steps,stride,paths}=loom
   const set=ease((amount-.52)/.385),pull=ease((amount-.28)/.355)
   const dark=day?[37,35,36]:[255,250,246],warm=day?[245,85,50]:[255,121,83]
   ctx.clearRect(-1,-1,2,2)
   for(let band=0;band<3;band++){
     const ink=band===2&&!letter?warm:dark
     const light=ctx.createLinearGradient(-.5,-.3,.5,.35)
     light.addColorStop(0,pigment([103,133,220],ink,set))
     light.addColorStop(.32,pigment([195,201,244],ink,set))
     light.addColorStop(.56,pigment([255,158,120],ink,set))
     light.addColorStop(.81,pigment([135,165,216],ink,set))
     light.addColorStop(1,pigment([255,212,172],ink,set))
     ctx.strokeStyle=light
     const layers=set===1?1:12
     for(let k=0;k<layers;k++){
       const j=(k*3+band)*PI/18
       ctx.lineWidth=mix(.014+.064*(k%3===0),band?.021:.037,set)
       ctx.globalAlpha=mix(k%3===0?.115:.34,1,set)
       ctx.beginPath()
       for(let i=0;i<steps;i++){
         const a=i*PI*2/steps,h=i*4,b=h+band*stride
         const twist=2*a+t*1.12+j+.9*gather
         const r=.47+.192*cos(twist)+.095*sin(3*a+.8*t)+.051*sin(j+t+5*a)
         const theta=a+.27*sin(twist)+.45*wind
         const force=reach[2]*.23*Math.max(0,cos(a)*reach[0]+sin(a)*reach[1])**3
         const x=r*cos(theta)+force*reach[0]
         const y=r*sin(theta)*(1-.26*work)+.1*sin(j+2*a+t)+force*reach[1]
         const u=ease((amount-.04-.05*sin(a+.6))/.64)
         const curl=(1-ease((amount-.35)/.56))*.137*cos(twist)*(band?1-pull:1)
         const sx=mix(paths[h],paths[b],pull)+paths[h+2]*curl/.0185
         const sy=mix(paths[h+1],paths[b+1],pull)+paths[h+3]*curl/.0185
         const px=mix(x,sx,u),py=mix(y,sy,u)
         const d=px*reach[0]+py*reach[1]
         const limit=Math.min(.91,Math.max(.22,data.stop||0))
         const push=(data.contactWeight||0)*Math.min(limit-d,.13*ease(d/.42))
         ctx.lineTo(px+reach[0]*push,py+reach[1]*push)
       }
       ctx.closePath();ctx.stroke()
     }
   }
 }
 return {canvas,draw}
}
