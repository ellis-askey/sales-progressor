export function makeCurrent(cv) {
  const common = `#version 300 es
precision highp float;
uniform float t,day,lum;
uniform vec3 mat,pose,skin;
uniform vec4 modes,touch;
uniform vec2 tilt;
// actions.x drives a travelling compression, y a wake, z clock time, w delivery.
uniform vec4 actions;
// reach.xy points along the impulse in world space, z draws the membrane, w is a returning wave.
uniform vec4 reach;
uniform vec3 skim;
uniform vec4 response; // text advance, seal, confirmation, held breath

uniform highp int passType;
const float PI=3.14159265;
const float T=6.2831853;
mat2 rot(float a){float c=cos(a),s=sin(a);return mat2(c,s,-s,c);}
float sq(float x){return x*x;}
float g(float x,float k){return exp(-x*x*k);}
`;
  const vert =
    common +
    `
layout(location=0) in vec2 coord;
out vec3 pos,norm,local;
out vec4 ink;
vec3 field(vec2 uv,float shell,out vec3 mark){
 float j=uv.y*T,a=uv.x*T;
 float glass=mat.x,silk=mat.y,skinny=mat.z;
 float u=t*.78-shell*(.04+.21*skinny);
 float work=modes.y,alert=modes.z,collect=modes.x;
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
 p.xz=rot(.82*u+.31*sin(1.34*u))*p.xz;
 p.xy=rot(-u*.44+.22*cos(u))*p.xy;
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
 // The alert starts on the side nearest the card and travels up through the glass.
 float call=actions.y;
 float ring=exp(-sq((p.y+.93-2.7*call+.13*shell-.21*p.x)*5.));
 // On a missed deadline the upper skin rises first. The underside follows in a rolled
 // wave, catching into a resonant skirt. There is no flat bell symbol on the surface.
 float h=a+.17*sin(3.*a+t)*sin(j)+.23*(1.-shell)*sin(2.*j+u)*cos(a);
 float hem=j+.38*sin(3.*a+t)+.42*sin(4.*a+2.*j-u)*(1.-shell);
 float rad=.331+.36*cos(hem)+.031*sin(4.*a+u*.81);
 float v=sin(h)*rad;
 float sway=.67*sin(u*.95+.25)+.3*cos(.56*u);
 float bell=smoothstep(.14,.56,-v);
 float crest=smoothstep(.04,.61,v);
 float rimWave=.05*sin(3.*h+1.5*u)+.029*cos(2.*h-.79*u);
 float outer=1.-(1.-shell)*(.107+.148*sq(sin(3.*hem+u)));
 float widthCall=cos(h)*rad*(.801+.445*bell+.135*g(v+.399,60.)-.038*crest);
 float heightCall=v*(1.034-.286*bell)+rimWave*(.34+.66*bell)+.051*crest;
 vec3 lift=vec3(widthCall,heightCall,.266*sin(hem)+.083*sin(3.*h-u)+.06*cos(5.*v+u));
 lift*=outer;
 lift.xz=rot(.34*sin(4.1*v-u*.8)+.161*sway)*lift.xz;
 lift.x+=.069*sin(6.*v-.92*u)*outer+.079*sway*crest+.032*sin(3.*h+u)*bell;
 lift.y+=.038*sin(5.*lift.x+u-.38)+.038*sin(4.*h+1.1*u)*crest-.059;
 lift.xy=rot(.114*sway+.339*lift.z)*lift.xy;
 lift.y+=.084*bell*sin(6.*lift.x-1.12*u+2.*lift.z);
 // Keep the winding of the dial through the moment the deadline tips.
 float crestMix=max(alert,smoothstep(0.,.25,call)*(1.-smoothstep(.8,1.,call)));
 float unload=sin(crestMix*PI)*call*call;
 vec3 loop=vec3(.152*cos(a+t),.124*sin(a+t),.18*sin(2.*j+u));
 p=mix(p,lift,crestMix*.979)*(1.+.41*unload)+unload*loop;
 ring=exp(-sq((p.y+.95-2.31*call+.144*shell-.126*p.x)*5.62));
 p.xz*=1.+.263*ring*alert;
 p.xy=rot(.194*alert*ring+.049*alert*sin(4.*p.y+call*5.))*p.xy;
 p.y+=alert*(.091*ring+.024*sin(4.*a+u)*(1.-shell));
 // Continuous nested folds become the faces, retaining flow below the skin.
 float delay=.06*shell+.13*(.5+.5*cos(a+u*.83));
 float blend=smoothstep(delay,.99,pose.x);
 float letter=pose.y;
 float bodyAngle=a+.17*sin(3.*a+t)*sin(j)+.23*(1.-shell)*sin(2.*j+u)*cos(a);
 float y=j+.38*sin(3.*a+t)+.42*sin(4.*a+2.*j-u)*(1.-shell);
 float R=.326+.356*cos(y)+.015*sin(4.*a-t);
 vec2 disk=vec2(cos(bodyAngle),sin(bodyAngle));
 vec2 rect=disk/pow(pow(abs(disk.x),9.)+pow(abs(disk.y),9.),1./9.);
 float internal=(1.-shell)*(.12+.33*sq(sin(j*3.+u+a))+.13*sin(5.*a+u*2.));
 vec2 obj=mix(disk,rect*vec2(1.12,.75),letter)*(R*(1.-internal));
 float thick=.17*sin(y);
 float flap=obj.y+.083-.72*abs(obj.x);
 thick+=letter*.062*smoothstep(-.04,.03,flap);
 float intake=response.y*letter;
 obj.y-=.151*intake*g(obj.x,6.)*smoothstep(-.08,.53,-obj.y);
 thick+=.094*intake*smoothstep(.0,.23,-flap);
 vec3 target=vec3(obj,thick+.055*sin(3.*bodyAngle+u)*sin(j)+.03*sin(7.*obj.x+u*2.));
 mark=target;
 target.xy*=1.+(.014*glass+.054*silk+.078*skinny)*sin(3.*a-2.2*u+.36*sin(j))*cos(2.*a+u);
 target.xz=rot(.18*sin(u*1.25)+.09*cos(u*.7))*target.xz;
 target.yz=rot(.135*cos(u*1.6))*target.yz;
 target.xy=rot(.055*sin(u*1.5))*target.xy;
 target.y+=letter*.043*cos(target.x*4.4+2.14*u)*sin(3.*a+u);
 target.xy*=1.+.043*response.x*sin(target.x*3.1+2.*u)*(1.-.47*shell);
 // Carry the silhouette through the turn so oppositely wound surfaces never flatten into a point.
 float seam=sin(blend*PI)*(1.-.64*alert);
 vec3 arc=cross(p,vec3(.53,.31,1.));
 vec3 turn=p*cos(seam*.7)+.59*seam*arc;
 p=mix(turn,target,blend)+seam*vec3(.139*cos(a+.67*u),.127*sin(a+.67*u),.14*cos(2.*j+u));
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

 // A rolling meniscus. The strand bundle turns to run along the print.
 // The thin forward edge curls back into the round core on release.
 if(skim.x>.001){
    float s=a+.24*sin(3.*a+u)+.07*sin(j+u);
    float k=j+2.*a-2.4*u;
    float r=.524+(.086*cos(k)+.031*sin(3.*s-u))*(1.-.46*skim.z);
    vec3 lens=vec3(r*cos(s),mix(.567,1.,skim.z)*r*sin(s),.124*sin(k)+.05*cos(2.*s+u));
    p=mix(p,lens,skim.x*(.995-.014*shell));
 }
 return p*1.025;
}
void main(){
 if(passType==3){gl_Position=vec4(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.,0.,1.);return;}
 vec3 aux;
 if(passType==1){
 pos=field(coord,0.,local);
 float a=coord.x*T,j=coord.y*T;
 float dice=fract(sin(coord.y*1478.)*3431.);
 float heat=.5+.5*sin(2.*a+j*.76+t*.83+.48*sin(3.*a-t));
 vec3 tint=mix(vec3(.19,.38,1.),vec3(1.,.23,.068),smoothstep(.25,.72,heat));
 tint=mix(tint,vec3(1.,.83,.54),smoothstep(.68,.96,heat));
 tint=mix(tint,vec3(1.,.35,.09),.34*modes.z);
 tint=mix(tint,vec3(.37,1.,.776),.43*response.z);
 float flash=.83*modes.x*g(cos(a+j+2.*t),11.)+pow(max(0.,cos(2.*a+.4*j-t*2.42)),18.);
 ink=vec4(tint,lum*(.027+.076*pow(dice,6.)+.055*flash)*(1.+.62*pos.z)*(.84+.77*mat.y+.49*mat.z));
 }else{
 pos=field(coord,1.,local);vec2 h=vec2(.00094,0.);
 vec3 dx=field(coord+h,1.,aux)-pos,dy=field(coord+h.yx,1.,aux)-pos;
 norm=normalize(cross(dx,dy)+vec3(0.,0.,1.e-10));
 }
 float w=1.-pos.z*.145;
 float size=length(pos.xy)/w;
 if(size>.8)pos.xy*=(.8+.16*(1.-exp(-6.25*(size-.8))))/size;
 gl_Position=vec4(pos.xy,-pos.z*.52,w);
}
`;

  const frag =
    common +
    `
in vec3 pos,norm,local;
in vec4 ink;
uniform vec2 resolution;
uniform sampler2D strands;
out vec4 colour;
float streak(vec3 r,vec3 d,float k){return g(dot(r,normalize(d)),k);}
float hand(vec2 p,float angle,float lengthH){
 vec2 h=rot(angle)*p;
 return length(h-vec2(0.,clamp(h.y,0.,lengthH)));
}
void main(){
 if(passType==1){colour=ink;return;}
 vec2 uv=gl_FragCoord.xy/resolution;
 vec4 core=texture(strands,uv);
 if(passType==3){colour=vec4(core.rgb,max(core.a,max(core.r,max(core.g,core.b))));return;}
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
 float obj=smoothstep(.1,.99,pose.x);
 float k=.93*glass+.16*silk+.67*mem;
 vec3 body=vec3(.022,.031,.078)+veil*milk*(k+.27*obj);
 body+=light*(k+.19)+fibre*(1.-.36*glass);
 float alpha=.23+.53*glass+.39*mem+.2*obj;
 if(obj>0.){
 vec2 q=local.xy;
 float line=q.y+.083-.72*abs(q.x);
 float sweep=.6+.4*cos(14.*length(q)-3.8*t);
 float dial=length(q);
 float h=min(hand(q,actions.z,.449),hand(q,actions.z/12.+1.0472,.292));
 float digits=pow(max(0.,cos(12.*atan(q.y,q.x))),18.)*g(dial-.561,1200.);
 vec3 hot=mix(vec3(.94,.91,1.),vec3(1.,.7,.37),sweep);
 vec3 clock=hot*(.165*g(dial-.607,6100.)+.73*digits+1.15*g(h,1610.)+.235*g(h,159.)+1.05*g(dial,290.));
 vec3 fold=hot*(g(line-.008,1190.)*(.55+.35*sweep)+.28*g(line,196.))-.18*g(line+.032,1070.)+.053*smoothstep(-.02,.02,line);
 float weight=.14+.37*g(dial,.88)+.34*g(h-.052,940.);
 body*=1.-obj*mix(weight,.38*g(line+.05,260.),pose.y);
 body+=obj*(mix(clock,fold,pose.y)+.045*sheen);
 }
 float alarm=modes.z;
 float front=smoothstep(-.12,.21,actions.y*3.-1.1-pos.y);
 vec3 amber=mix(vec3(.88,.18,.062),vec3(1.,.57,.19),.5+.5*sin(3.*f+t));
 body=mix(body,body*vec3(1.09,.88,.71)+amber*(.11+.42*milk),alarm*front*.82);
 body+=alarm*vec3(.71,.44,.22)*g(actions.y*3.-1.05-pos.y,45.);
 float skirt=pos.y+.39-.059*sin(7.*pos.x-t*.85)-.08*pos.z;
 body+=alarm*vec3(.72,.46,.215)*g(skirt,265.)*(.35+.22*sin(9.*pos.x-t));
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
 colour=vec4(reflected,max(opacity,max(reflected.r,max(reflected.g,reflected.b))));
}`;

  let economy,
    compact,
    quality = 0,
    inkDensity = 1;
  let gl = cv.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: true,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: false,
  });
  let prog,
    fb,
    tex,
    meshes = [],
    loc = {};
  const clamp = (n, a, b) => Math.max(a, Math.min(n, b));
  function mesh(w, v, threads) {
    const data = [],
      idx = [];
    for (let y = 0; y <= v; y++) {
      for (let x = 0; x <= w; x++) {
        data.push(x / w, y / v);
        let i = y * (w + 1) + x;
        if (threads) idx.push(i);
        else if (x < w && y < v) idx.push(i, i + 1, i + w + 1, i + 1, i + w + 2, i + w + 1);
      }
      if (threads) idx.push(4294967295);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(idx), gl.STATIC_DRAW);
    return [vao, idx.length];
  }
  function init() {
    prog = gl.createProgram();
    for (const [kind, src] of [
      [gl.VERTEX_SHADER, vert],
      [gl.FRAGMENT_SHADER, frag],
    ]) {
      let shader = gl.createShader(kind);
      gl.shaderSource(shader, src);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(prog, shader);
    }
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(prog));
    gl.useProgram(prog);
    for (const a of [
      "t",
      "day",
      "lum",
      "mat",
      "pose",
      "skin",
      "modes",
      "touch",
      "tilt",
      "passType",
      "resolution",
      "actions",
      "reach",
      "response",
      "skim",
    ])
      loc[a] = gl.getUniformLocation(prog, a);
    meshes = [mesh(100, 44, false), mesh(86, 184, true)];
    tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    for (let k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
    for (let k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
  function sizeCanvas(k) {
    if (cv.width !== k || cv.height !== k) {
      cv.width = cv.height = k;
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, k, k, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    }
  }
  function draw(
    { t, day, gather, work, alert, letter, clock, wind, angle, funnel, rise, hands, flight, reach, response, skim },
    control,
  ) {
    const { sx, sy, sh, x, y, h, pulse, turn, pitch } = control;
    gl.uniform3f(loc.skim, ...(skim || [0, 0, 0]));
    gl.uniform4f(loc.actions, funnel, rise, hands, flight);
    gl.uniform4f(loc.reach, ...reach);
    gl.uniform4f(loc.response, ...response);
    let [vao, count] = meshes[1];
    gl.viewport(0, 0, cv.width, cv.height);
    gl.bindVertexArray(vao);
    gl.uniform2f(loc.resolution, cv.width, cv.height);
    gl.uniform1f(loc.t, t);
    gl.uniform1f(loc.lum, (cv.width * inkDensity) / 794);
    gl.uniform1f(loc.day, +day);
    gl.uniform3f(loc.mat, 0, 0, 1);
    gl.uniform3f(loc.pose, letter + clock, letter, wind);
    gl.uniform4f(loc.modes, gather, work, alert, angle);
    gl.uniform3f(loc.skin, sx, sy, sh);
    gl.uniform4f(loc.touch, x, y, h, pulse);
    gl.uniform2f(loc.tilt, turn, pitch);
    gl.disable(gl.DEPTH_TEST);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE, gl.ONE, gl.ONE);
    gl.uniform1i(loc.passType, 1);
    gl.drawElements(gl.LINE_STRIP, count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(loc.passType, 3);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.DEPTH_TEST);
    gl.bindVertexArray(meshes[0][0]);
    gl.uniform1i(loc.passType, 0);
    gl.drawElements(gl.TRIANGLES, meshes[0][1], gl.UNSIGNED_INT, 0);
  }

  if (!gl) return null;
  init();
  // Keep the live surface stable. Some WebKit compositors lose the texture on resize.
  sizeCanvas(Math.round(Math.min(396, 201 * Math.min(2, devicePixelRatio * 1.3))));
  economy = meshes;
  compact = [mesh(58, 28, false), mesh(56, 107, true)];
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE) return null;
  return {
    draw,
    reduce(heavy) {
      const level = heavy ? 2 : 1;
      if (quality >= level) return;
      quality = level;
      meshes = heavy ? compact : economy;
      inkDensity = heavy ? 3.2 : 1.63;
    },
  };
}
