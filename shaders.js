/* All of the flower's shape lives here, as functions of the genome uniforms.
   Nothing is baked into a mesh, so any lily can morph into any other. */
const GLSL_COMMON = `
precision highp float;
const float PI = 3.14159265;
uniform vec3 uZen, uHor, uSun, uSunDir, uEye;
uniform vec3 uSkyH, uSkyZ;
uniform float uT, uNight, uMist, uDark, uCalm, uGrain;
float hash(float n){ return fract(sin(n*12.9898)*43758.5453); }
float hash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float noise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x), mix(hash2(i+vec2(0,1)),hash2(i+vec2(1,1)),f.x), f.y); }
vec3 skyCol(vec3 d){
  float y = max(d.y, 0.);
  vec3 c = mix(uSkyH, uSkyZ, pow(y, .62));
  float s = max(dot(d, uSunDir), 0.);
  c += uSun * (.10*pow(s, 5.) + .22*pow(s, 40.)) * (1.-.6*uNight)*(1.-uDark);
  return c;
}
vec3 fog(vec3 c, vec3 P){
  vec3 d = P - uEye; float l = length(d);
  float f = 1. - exp(-pow(l*mix(.012,.085,uMist), 1.5));
  vec3 dir = d/max(l,1e-4); dir.y = max(dir.y, 0.);
  c *= mix(1., smoothstep(.3,.95,uCalm)*.8, uDark*smoothstep(5.,7.5,length(P.xz)));  // in the dark, the field waits for stillness
  return mix(c, skyCol(normalize(dir+vec3(0,1e-4,0))), f);
}
`;

const GLSL_MOVE = `
uniform mat4 uVP;
uniform float uWind, uLife, uPt;
uniform highp sampler2D uPluck;
vec3 sway(vec3 p){
  float h = max(p.y+.4, 0.); h = h*h*uWind;
  float a = sin(uT*.8 + p.x*.35 + p.z*.5) + .45*sin(uT*1.9 + p.x*.9);
  float b = sin(uT*.63 + p.z*.4 + 2.) + .4*sin(uT*1.57 + p.x*.5);
  return vec3(a*.032, -abs(a)*.006, b*.026)*h;
}
void basis(vec3 ax, out vec3 X, out vec3 Y){
  X = cross(vec3(0,1,0), ax); if(dot(X,X)<1e-4) X = vec3(1,0,0);
  X = normalize(X); Y = cross(ax, X);
}
mat3 rotAx(vec3 a, float t){ float c=cos(t), s=sin(t), k=1.-c;
  return mat3(c+a.x*a.x*k, a.y*a.x*k+a.z*s, a.z*a.x*k-a.y*s,
              a.x*a.y*k-a.z*s, c+a.y*a.y*k, a.z*a.y*k+a.x*s,
              a.x*a.z*k+a.y*s, a.y*a.z*k-a.x*s, c+a.z*a.z*k); }
/* life: 0 bud, .5 open, 1 withered. The field waits for stillness to open. */
float lifeOf(float off, float field, float seed){
  if(field>.5){ float s = fract(seed*7.31); return mix(.05+.2*fract(seed*3.7), .46+.16*s, smoothstep(s*.6, s*.6+.4, uCalm)); }
  return clamp(uLife + off*smoothstep(0.,.3,uLife)*(1.-smoothstep(.6,1.,uLife)), 0., 1.);
}
`;

const VS_PETAL_HEAD = `
layout(location=0) in vec4 aUV;      // u, v, jitter, seed
layout(location=3) in vec4 iPos;     // xyz, scale
layout(location=4) in vec4 iAxis;    // xyz, azimuth
layout(location=5) in vec4 iMeta;    // kind (0 petal, 1 leaf), layer, seed, life offset
layout(location=6) in vec4 iSlot;    // flower, petal, field, hue offset
uniform float uTube,uFlare,uWidth,uPoint,uRuffle,uTwist;
out vec2 vUV; out vec3 vN, vP; out vec4 vInfo; out float vW;
#ifdef PICK
flat out vec2 vId;
#endif
#ifdef DOTS
flat out vec4 vCol;
#endif
float gB, gWilt, gSeed, gLeaf, gLayer;
float phiAt(float u){
  if(gLeaf>.5) return .35 + (1.05+.5*hash(gSeed+3.))*u*u + .15*u;
  float tb = uTube, k = clamp((u-tb)/(1.-tb), 0., 1.);
  float base = mix(.62, .19, smoothstep(0.,.5,tb));
  float end = mix(.42, 3.55, uFlare) + (hash(gSeed)-.5)*.28 - gLayer*.12;
  float op = base*smoothstep(0.,.1,u) + (end-base)*pow(k, mix(1.7,1.,uFlare));
  float bud = .40*cos(PI*pow(u,.9));
  float b = smoothstep(0., 1., gB*1.75 - (1.-u)*.75);
  return mix(bud, op, b) + gWilt*(u*.9 + .5*sin(u*7.+gSeed*20.)*u);
}
float widthAt(float u, float r){
  float W = gLeaf>.5 ? .075 : uWidth*(mod(gLayer,2.)<.5 ? .78 : 1.);
  float pt = gLeaf>.5 ? .9 : uPoint;
  float w = W*mix(.3, 1., smoothstep(0.,.5,u))*pow(max(1.-pow(clamp(u,0.,1.), mix(6.,2.1,pt)),0.), mix(.5,.95,pt));
  if(gLeaf<.5) w = mix(min(w, max(r,.02)*1.25), w, smoothstep(0.,.5,gB))*(1.-.35*gWilt);
  return max(w, 1e-4);
}
vec3 local(float u, float v, float r, float z, float ph){
  float w = widthAt(u, r), s = v*w, b = gLeaf>.5 ? 1. : gB;
  float hug = gLeaf>.5 ? 0. : mix(1., 1.-smoothstep(uTube*.75, uTube+.3, u), smoothstep(0.,.8,b));
  float kap = min(mix(.55/max(uWidth,.05), 1./max(r,.02), hug), 1.35/w) + .001;
  float lat = sin(kap*s)/kap, n = (1.-cos(kap*s))/kap;
  float av = abs(v), q = gLeaf>.5 ? .05 : uRuffle*b + gWilt*.5;
  n += q*w*.55*pow(av,2.2)*smoothstep(.1,.55,u)*(sin(u*19.+gSeed*40.+v*1.3) + .45*sin(u*43.+gSeed*71.-v*2.));
  n -= .07*w*exp(-v*v/.012);
  float tw = gLeaf>.5 ? (hash(gSeed+9.)<.5?-1.:1.)*(.35+.9*u) : (hash(gSeed+9.)-.5)*2.*uTwist*u*u*b*1.6, c = cos(tw), d = sin(tw);
  vec2 k = vec2(lat*c-n*d, lat*d+n*c);
  k.x += (hash(gSeed+5.)-.5)*.16*u*u*b;
  return vec3(r - cos(ph)*k.y, k.x, z + sin(ph)*k.y);
}
`;

const VS_PETAL_MAIN = `
void main(){
  float u = aUV.x, v = aUV.y;
  gLeaf = iMeta.x; gLayer = iMeta.y; gSeed = iMeta.z;
  float life = lifeOf(iMeta.w, iSlot.z, gSeed + iSlot.x*.17);
  if(iSlot.z>.5) life = lifeOf(0., 1., iSlot.x*.137);
  gB = smoothstep(.02,.5,life); gWilt = gLeaf>.5 ? 0. : smoothstep(.72,1.,life);
  float r = .028 + .008*(1.-gLayer*.3), z = 0., N = 10., du = u/N;
  for(float i=0.;i<10.;i++){ float p = phiAt((i+.5)*du); r += sin(p)*du; z += cos(p)*du; }
  r *= 1.-.055*gLayer*(1.-.4*gB);
  float ph = phiAt(u), e = .006;
  vec3 p0 = local(u, v, r, z, ph);
  vec3 pu = local(u+e, v, r+sin(ph)*e, z+cos(ph)*e, phiAt(u+e));
  vec3 pv = local(u, v+e*2., r, z, ph);
  vec3 n = cross(pu-p0, pv-p0); n = normalize(n + vec3(0,0,1e-9));
  p0 += n*aUV.z*.05;
  vec3 A = iAxis.xyz, X, Y; basis(A, X, Y);
  float ca = cos(iAxis.w), sa = sin(iAxis.w);
  vec3 R = X*ca+Y*sa, S = -X*sa+Y*ca;
  mat3 M = mat3(R, S, A);
  float sc = iPos.w*(iSlot.z>.5||gLeaf>.5 ? 1. : mix(.62,1.,smoothstep(0.,.45,life)));
  vec3 off = M*p0*sc; n = M*n;
  off.y -= gWilt*u*u*.42*iPos.w;
  vec3 root = iPos.xyz + sway(iPos.xyz);
  float flut = (gLeaf>.5?.03:.016)*uWind*u*u;
  off += n*flut*sin(uT*2.3+gSeed*30.+u*3.)*iPos.w;
  vec3 P = root + off;
  float fallen = 0., hide = 0.;
  if(iSlot.z<.5 && gLeaf<.5){
    vec4 pk = texelFetch(uPluck, ivec2(int(iSlot.y+.5), int(iSlot.x+.5)), 0);
    float dt = uT - pk.x;
    if(pk.y>0. && dt<15.){
      if(dt<11.){
        vec3 c = iPos.xyz + (A*.3+R*.3)*iPos.w, o = P - sway(iPos.xyz) - c;
        float ld = smoothstep(pk.y-.5, pk.y+.3, dt), tf = min(dt, pk.y);
        o = rotAx(normalize(vec3(hash(gSeed)-.5,.35,hash(gSeed+1.)-.5)), tf*1.5+ .12*sin(uT*.7)*ld)*o;
        n = rotAx(normalize(vec3(hash(gSeed)-.5,.35,hash(gSeed+1.)-.5)), tf*1.5)*n;
        o.y *= mix(1., .16, ld);
        float drop = .55*(tf-(1.-exp(-2.*tf))*.5);
        c.y = mix(c.y-drop, .05+.012*sin(uT*1.3+gSeed*9.), ld);
        c.xz += vec2(sin(tf*2.1+gSeed*6.), cos(tf*1.7+gSeed*9.))*.22*min(tf,1.) + R.xz*.25*min(tf,2.) + vec2(.04,.02)*max(dt-pk.y,0.);
        o *= 1.-smoothstep(9.,11.,dt);
        P = c+o; fallen = 1.;
      } else { P = root + off*smoothstep(11.,14.8,dt); }
    }
  }
#ifndef DOTS
  vUV = vec2(u,v); vN = n; vP = P; vW = widthAt(u,r)*iPos.w/max(sc,.01);
  vInfo = vec4(gLeaf, gSeed, iSlot.w, gWilt);
#endif
  gl_Position = uVP*vec4(P,1.);
  gl_PointSize = clamp(uPt*(.6+.9*aUV.w)/gl_Position.w, 1., 13.);
#ifdef DOTS
  // all fragments of a point share one value, so shade it once here instead of once per fragment
  if(uClip>.5 && P.y<0.) gl_Position = vec4(2.,2.,2.,1.);
  else vCol = clamp(petalFace(vec2(u,v), n, P, vec4(gLeaf, gSeed, iSlot.w, gWilt), widthAt(u,r)*iPos.w/max(sc,.01)), 0., 6.);
#endif
#ifdef PICK
  vId = vec2(iSlot.x+1., iSlot.y+1.); if(gLeaf>.5||fallen>.5) gl_Position = vec4(2,2,2,1);
#endif
}`;

const PETAL_SHADE = `
uniform vec3 cPetal,cEdge,cThroat,cBack,cSpot,cVein,cLeaf;
uniform float uEdgeW,uThroatS,uSpots,uSpotSize,uVeins,uBand,uSheen,uGlow,uTrans,uWeight,uClip,uXray;
vec3 hue(vec3 c, float a){ float s=sin(a), k=cos(a); vec3 w=vec3(.57735); return max(c*k + cross(w,c)*s + w*dot(w,c)*(1.-k), 0.); }
/* the light on one point of a petal; shared by the surface shader and, for points, the vertex shader */
vec4 petalFace(vec2 vUV, vec3 N, vec3 vP, vec4 vInfo, float vW){
  float u = vUV.x, v = vUV.y, av = abs(v), leaf = vInfo.x, wilt = vInfo.w;
  float grain = hash2(floor(vUV*vec2(420.,150.))+vInfo.y);
  vec3 V = normalize(uEye-vP);
  float inside = dot(N,V)>0. ? 1. : 0.;    // which face of the petal we see
  if(dot(N,V)<0.) N = -N;
  // veins run along constant v, so they gather at the tip as real lily veins do
  float vv = v*9. + .5*noise(vec2(u*5., v*4.+vInfo.y*9.))*(.3+av);
#ifdef DOTS
  // the fragments of one point all share the same value, so no screen-space derivative varies across it
  float aa = 0.; vec3 T = vec3(.57735027);
#else
  float aa = fwidth(vv)*2.;
  vec3 T = normalize(dFdx(vP)*1e2+1e-6);
#endif
  float ln = abs(fract(vv)-.5)*2.;
  float vein = smoothstep(.72-aa, 1., ln)*(1.-smoothstep(.35,.9,aa));
  float side = abs(fract(vv*3. + u*16.*sign(v))-.5)*2.;
  vein = max(vein, .35*smoothstep(.86,1.,side)*(1.-smoothstep(.2,.5,aa*2.)));
  float streak = noise(vec2(u*7.+vInfo.y*5., v*26.));
  vec3 a;
  float spot = 0.; vec2 sg = vec2(0.);
  if(leaf>.5){
    a = cLeaf*(.65+.5*streak); a = mix(a, a*1.7+.02, exp(-v*v/.004)*.6);
  } else {
    float e = smoothstep(1.-uEdgeW*1.15-.02, 1.02, av + (streak-.5)*.22*uEdgeW + smoothstep(.8,1.,u)*uEdgeW*.6) * smoothstep(.1,.42,u);
    vec3 face = mix(cPetal, cEdge, e);
    float band = exp(-v*v/mix(.01,.06,uBand))*smoothstep(0.,.12,u)*(1.-smoothstep(.55,.97,u));
    face = mix(face, cVein, band*uBand*.85);
    float th = 1.-smoothstep(uThroatS*.35, uThroatS+.02, u + av*.16 + (streak-.5)*.14);
    face = mix(face, cThroat, th*step(.005,uThroatS));
    face = mix(face, cVein, vein*uVeins*.7);
    if(uSpots>.005 && inside>.5){
      float sz = mix(.018,.055,uSpotSize); vec2 g = vec2(u, v*max(vW,.03))/sz, id = floor(g);
      float zone = smoothstep(.06,.16,u)*(1.-smoothstep(.45+.3*uSpots,.75+.2*uSpots,u))*(1.-smoothstep(.6,.95,av));
      for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
        vec2 c = id+vec2(i,j); float h = hash2(c+floor(vInfo.y*97.));
        if(h<uSpots*zone){ vec2 d = g-c-.5-(vec2(hash2(c+7.),hash2(c+13.))-.5)*.7; d.x*=.72;
          float rr = .22+.24*hash2(c+3.), m = 1.-smoothstep(rr*.65,rr,length(d)); if(m>spot){spot=m; sg=d/rr;} }
      }
      face = mix(face, cSpot, spot*.92);
    }
    vec3 back = mix(cBack, cEdge, e*.5); back = mix(back, cVein, vein*uVeins*.35);
    back = mix(back, mix(cBack, cLeaf, .6), exp(-v*v/.02)*(1.-smoothstep(.2,.9,u))*.6);
    a = mix(back, face, inside);
    a = hue(a, vInfo.z);
    a = mix(a, vec3(.36,.2,.07)*(.6+.6*dot(a,vec3(.4))), wilt*(.5+.4*smoothstep(.4,1.,av+u*.3)));
  }
  vec3 B = cross(N,T); B /= max(length(B), 1e-4);   // can collapse to zero; normalize() would then give a pixel no valid light
  N = normalize(N + (T*(streak-.5)*.22 + B*(noise(vec2(u*40.,v*30.))-.5)*.12)*(1.-.5*leaf) + (T*sg.x+B*sg.y)*spot*.3);
  float nv = max(dot(N,V),0.), nl = dot(N,uSunDir);
#ifdef SOFT
  // radiograph: density adds up whatever the draw order
  float den = (.16+.11/(nv+.16))*(1.+vein*1.1*(.3+uVeins)+spot*1.6+.6*exp(-v*v/.003))*(.75+.5*smoothstep(.9,1.,av))*uWeight;
  float dep = min(length(vP-uEye)/60.,1.);
  if(uXray<.5) return vec4(exp(-den*(1.12-a)*1.5), dep);
  return vec4(a*den*.42*(1.+uGlow), dep);
#else
  float occ = leaf>.5 ? .9 : mix(mix(.3,1.,smoothstep(0.,.5,u)), .86, 1.-inside);
  occ *= .8+.2*smoothstep(.0,.35,av+.15*(1.-leaf));
  vec3 amb = mix(uHor*.9, uZen*.6+uHor*.5, N.y*.5+.5)*.66;
  float wrap = max((nl+.35)/1.35, 0.);
  float thru = max((-nl+.25)/1.25, 0.);
  vec3 sat = a*mix(vec3(1.), a/max(max(a.r,max(a.g,a.b)),.02), .7);
  vec3 c = a*(amb*occ + uSun*wrap*wrap*.82*occ);
  c += sat*uSun*thru*(1.02*uTrans)*(.55+.45*smoothstep(.1,.9,u))*(1.-.45*vein*uVeins)*(1.-.6*spot)*mix(.5,1.,occ)*(leaf>.5?.6:1.);
  float rim = pow(1.-nv, 3.);
  c += (uHor*.35+uSun*.12)*rim*(.35+.65*av)*mix(a,vec3(1.),.35);
  vec3 H = normalize(uSunDir+V); c += uSun*pow(max(dot(N,H),0.),38.)*.16*(.6+streak);
  c += uSheen*(.5+.5*cos(6.283*(vec3(0.,.33,.67)+nv*1.3+u*.5)))*(.06+.6*rim)*(1.-leaf)*(.3+uHor);
  c += a*uGlow*(1.-leaf)*(.35+1.3*vein+.9*exp(-u*4.)+.5*smoothstep(.85,1.,av))*(1.-spot);
  c *= mix(1., .66+.68*grain, uGrain);
  return vec4(fog(c, vP), min(length(vP-uEye)/60., 1.));
#endif
}`;

const FS_PETAL = `
in vec2 vUV; in vec3 vN, vP; in vec4 vInfo; in float vW;
out vec4 o;
void main(){
  if(uClip>.5 && vP.y<0.) discard;
#ifndef SOFT
  float grain = hash2(floor(vUV*vec2(420.,150.))+vInfo.y);
  if(noise(vUV*vec2(38.,15.)+vInfo.y*31.)*.75+grain*.25 > uWeight*1.02) discard;
#endif
  // one invalid pixel would be spread into a white flash by the glow, so keep every value finite
  o = clamp(petalFace(vUV, vN/max(length(vN), 1e-4), vP, vInfo, vW), 0., 6.);
}`;
const FS_DOT = `precision highp float; flat in vec4 vCol; out vec4 o; void main(){ o = vCol; }`;

const VS_STEM = `
layout(location=0) in vec2 aT;       // t along, angle around
layout(location=3) in vec4 iA;       // start, radius
layout(location=4) in vec4 iB;       // control, seed
layout(location=5) in vec4 iC;       // end, grow
out vec3 vN, vP; out vec2 vUV;
void main(){
  float t = aT.x*iC.w, m = 1.-t;
  vec3 p = m*m*iA.xyz + 2.*m*t*iB.xyz + t*t*iC.xyz;
  vec3 d = normalize(m*(iB.xyz-iA.xyz) + t*(iC.xyz-iB.xyz) + vec3(1e-5));
  vec3 X, Y; basis(d, X, Y); vec3 n = X*cos(aT.y)+Y*sin(aT.y);
  float r = iA.w*(1.-.35*t)*(1.+.35*smoothstep(.93,1.,t));
  vec3 P = p + sway(p) + n*r; vN = n; vP = P; vUV = vec2(t, aT.y);
  gl_Position = uVP*vec4(P,1.); gl_PointSize = clamp(uPt/gl_Position.w, 1., 10.);
}`;
const FS_STEM = `
in vec3 vN, vP; in vec2 vUV; uniform vec3 cLeaf; uniform float uClip; out vec4 o;
void main(){
  if(uClip>.5 && vP.y<0.) discard;
  vec3 N = normalize(vN), V = normalize(uEye-vP);
  vec3 a = cLeaf*(.75+.35*noise(vec2(vUV.x*90., vUV.y*5.)));
  vec3 c = a*(mix(uHor*.8,uZen*.5+uHor*.5,N.y*.5+.5)*.7 + uSun*max((dot(N,uSunDir)+.3)/1.3,0.)*.9);
  c += (uHor*.4+uSun*.15)*pow(1.-max(dot(N,V),0.),3.)*.6;
  c *= mix(1., .5+hash2(floor(vUV*vec2(900.,40.))), uGrain);
  o = vec4(fog(c,vP), min(length(vP-uEye)/60.,1.));
}`;

const VS_STAMEN = `
layout(location=0) in vec4 aT;       // t or s, angle, part (0 filament, 1 anther), -
layout(location=3) in vec4 iPos; layout(location=4) in vec4 iAxis;
layout(location=5) in vec4 iMeta;    // 1 = pistil, -, seed, life offset
layout(location=6) in vec4 iSlot;
uniform float uStam, uSpread, uAnther;
out vec3 vN, vP; out vec3 vI;
void main(){
  float life = iSlot.z>.5 ? lifeOf(0.,1.,iSlot.x*.137) : lifeOf(iMeta.w,0.,0.);
  float b = smoothstep(.1,.5,life), w = smoothstep(.75,1.,life), pis = iMeta.x;
  float L = uStam*(pis>.5?1.16:.92+.16*hash(iMeta.z))*mix(.45,1.,b)*(1.-.35*w);
  float sp = (pis>.5 ? .1 : uSpread*(.85+.3*hash(iMeta.z+2.)))*b;
  float t = aT.z<.5 ? aT.x : 1.;
  vec3 c = vec3(L*sp*t*t, 0., L*t*(1.-.25*sp*t));
  vec3 d = normalize(vec3(2.*L*sp*t, 0., L*(1.-.5*sp*t)));
  vec3 s = vec3(0,1,0), q = cross(d, s), n, p;
  if(aT.z<.5){ n = s*cos(aT.y)+q*sin(aT.y); p = c + n*(pis>.5?.0095:.0072)*(1.-.35*t); }
  else {
    float k = aT.x, rr = sqrt(max(1.-k*k,0.));
    if(pis>.5){ float lob = 1.+.22*cos(3.*aT.y); n = normalize(s*cos(aT.y)*rr+q*sin(aT.y)*rr+d*k); p = c + (s*cos(aT.y)*rr*lob+q*sin(aT.y)*rr*lob)*.03 + d*k*.018; }
    else {
      float sw = .5*sin(uT*1.4+iMeta.z*20.)*uWind + (hash(iMeta.z+4.)-.5)*1.1;
      vec3 ax = normalize(q*cos(sw)+d*sin(sw)), up = cross(ax, s);
      n = normalize((s*cos(aT.y)+up*sin(aT.y))*rr + ax*k*.25);
      p = c + ax*k*.085*uAnther + (s*cos(aT.y)+up*sin(aT.y))*rr*.021*uAnther*(1.-.25*abs(cos(aT.y)));
    }
  }
  vec3 A = iAxis.xyz, X, Y; basis(A,X,Y);
  mat3 M = mat3(X*cos(iAxis.w)+Y*sin(iAxis.w), -X*sin(iAxis.w)+Y*cos(iAxis.w), A);
  if(aT.z<.5) p = c + (p-c)*mix(.12, 1., smoothstep(.02, .6, distance(iPos.xyz + sway(iPos.xyz) + M*c*iPos.w, uEye)));  // never block the view from inside
  vec3 P = iPos.xyz + sway(iPos.xyz) + M*p*iPos.w; P.y -= w*t*t*.18*iPos.w;
  vN = M*n; vP = P; vI = vec3(aT.z, pis, t);
  gl_Position = uVP*vec4(P,1.); gl_PointSize = clamp(uPt*.8/gl_Position.w, 1., 9.);
}`;
const FS_STAMEN = `
in vec3 vN, vP, vI; uniform vec3 cAnther, cFil, cLeaf; uniform float uClip, uGlow; out vec4 o;
void main(){
  if(uClip>.5 && vP.y<0.) discard;
  vec3 N = normalize(vN), V = normalize(uEye-vP);
  float g = hash2(floor(vP.xy*420.)+floor(vP.z*420.));
  vec3 a = vI.x>.5 ? (vI.y>.5 ? mix(cFil,cLeaf,.45) : cAnther*(.6+.75*g)) : mix(mix(cFil,cLeaf,.35), cFil, vI.z);
  vec3 c = a*(mix(uHor*.8,uZen*.5+uHor*.5,N.y*.5+.5)*.8 + uSun*max((dot(N,uSunDir)+.45)/1.45,0.)*.95);
  c += (uHor*.4)*pow(1.-max(dot(N,V),0.),3.)*.5 + a*uGlow*.8;
  o = vec4(fog(c,vP), min(length(vP-uEye)/60.,1.));
}`;

const VS_FULL = `out vec2 vQ; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2); vQ = p; gl_Position = vec4(p*2.-1., .99999, 1.); }`;
const FS_SKY = `
in vec2 vQ; uniform mat4 uIVP; out vec4 o;
void main(){
  vec4 f = uIVP*vec4(vQ*2.-1., 1., 1.); vec3 d = normalize(f.xyz/f.w - uEye);
  vec3 c = skyCol(d);
  float az = atan(d.x, -d.z), y = max(d.y,0.);
  float m = noise(vec2(az*2.+uT*.012, y*9.))*.6 + noise(vec2(az*5.-uT*.02, y*22.))*.4;
  c = mix(c, uSkyH*1.12+uSun*.05*(1.-uDark), (m-.35)*exp(-y*4.5)*.5*(.4+uMist));
  vec2 g = vec2(az*70., d.y*90.); float h = hash2(floor(g));
  if(h>.987 && d.y>.05) c += uNight*(1.-uDark)*smoothstep(.45,.0,length(fract(g)-.5))*(.35+.35*sin(uT*1.5+h*900.))*smoothstep(.05,.4,d.y);
  o = vec4(c, 1.);
}`;

const VS_WATER = `uniform mat4 uVP; out vec3 vP; void main(){ vec2 p = vec2((gl_VertexID<<1)&2, gl_VertexID&2)*2.-1.;
  vec2 q = vec2(float(gl_VertexID%2)*2.-1., float(gl_VertexID/2)*2.-1.); vP = vec3(uEye.x+q.x*90., 0., uEye.z+q.y*90.); gl_Position = uVP*vec4(vP,1.); }`;
const FS_WATER = `
in vec3 vP; uniform sampler2D uRef; uniform vec2 uRes; uniform vec4 uRip[8]; uniform float uWind; out vec4 o;
void main(){
  vec3 d = vP-uEye; float l = length(d); vec3 V = -d/l;
  vec2 s = vec2(0.), x = vP.xz;
  s += (vec2(noise(x*1.3+uT*.18), noise(x*1.3+vec2(9.,3.)-uT*.15))-.5)*.10*(.35+uWind);
  s += (vec2(noise(x*5.+uT*.5), noise(x*5.+vec2(4.,8.)-uT*.45))-.5)*.05*(.3+uWind)/(1.+l*.08);
  for(int i=0;i<8;i++){ float t = uT-uRip[i].z; if(t<0.||t>6.) continue;
    vec2 q = x-uRip[i].xy; float r = length(q), k = r-t*.75;
    s += q/max(r,.01)*sin(k*22.)*exp(-k*k*14.)*exp(-t*.75)*.28*uRip[i].w; }
  vec2 uv = gl_FragCoord.xy/uRes + vec2(s.x, s.y*1.5)*.32/(1.+l*.05);
  vec3 R = texture(uRef, clamp(uv,.002,.998)).rgb;
  float F = .42+.58*pow(1.-max(V.y,0.), 3.);
  vec3 deep = mix(uSkyZ, uSkyH, .35)*.34;
  vec3 c = mix(deep, R, F)*(1.-.62*uDark);
  vec3 n = normalize(vec3(-s.x*3.,1.,-s.y*3.));
  c += uSun*pow(max(dot(reflect(-V,n),uSunDir),0.),420.)*.6*(1.-uDark);
  o = vec4(fog(c,vP), min(l/60.,1.));
}`;

const VS_MOTE = `
layout(location=0) in vec4 aM; uniform mat4 uVP; uniform float uPt, uWind, uPollen; uniform vec3 uHeart; out float vA, vD;
void main(){
  vec3 box = vec3(9.,4.2,9.), c = vec3(uHeart.x,2.,uHeart.z);
  vec3 p = aM.xyz*box + vec3(uT*.06*(.4+uWind), uT*.02*(aM.w-.3), uT*.03);
  p += .25*vec3(sin(uT*.4+aM.w*50.), sin(uT*.3+aM.w*80.), cos(uT*.37+aM.w*60.));
  p = mod(p, box) - box*.5 + c;
  vec3 orb = uHeart + (.35+1.1*fract(aM.w*17.))*vec3(sin(uT*.25+aM.w*90.), .7*sin(uT*.31+aM.x*40.), cos(uT*.22+aM.w*90.));
  p = mix(p, orb, step(aM.w,.4)*smoothstep(.45,1.,uCalm)*.85);
  gl_Position = uVP*vec4(p,1.); float w = gl_Position.w; vD = min(distance(p,uEye)/60.,1.);
  vA = step(fract(aM.w*31.), uPollen)*smoothstep(.06,.5,w)*step(0.,p.y)*(.35+.65*sin(uT*.9+aM.w*70.)*sin(uT*.9+aM.w*70.));
  gl_PointSize = clamp(uPt*(.7+1.3*fract(aM.w*57.))*1.6/w, 1.5, 34.);
  vA *= min(1., 14./gl_PointSize);
}`;
const FS_MOTE = `in float vA, vD; uniform vec3 cAnther; out vec4 o;
void main(){ float r = length(gl_PointCoord-.5)*2.; float a = smoothstep(1.,.0,r); if(a*vA<.06) discard; o = vec4((uSun*.6+cAnther*.7+.1)*a*a*vA*.55*(1.-.45*uDark), vD); }`;

const FS_POST = `
in vec2 vQ; uniform sampler2D uTex; uniform vec2 uRes; uniform float uFocus, uAper, uSeed; out vec4 o;
float coc(float d){ d *= 60.; return clamp((d-uFocus)/max(d,.05), -1.2, 1.)*uAper; }
void main(){
  vec4 b = texture(uTex, vQ); float c0 = coc(b.a), px = uRes.y/1000.;
  vec3 sum = b.rgb; float tot = 1.;
  float a0 = .5;
  for(int i=1;i<=28;i++){
    float f = sqrt((float(i)-.5+a0*.5)/28.), an = a0*.5 + float(i)*2.39996; float rad = f*15.*px;
    vec4 s = texture(uTex, vQ + vec2(cos(an),sin(an))*rad/uRes);
    float cs = abs(coc(s.a)), need = f;
    float own = s.a < b.a ? cs : min(cs, abs(c0));
    float w = smoothstep(need-.12, need+.12, own); sum += s.rgb*w; tot += w;
  }
  vec3 c = sum/tot, g = vec3(0.);
  for(int i=0;i<6;i++){ float an = float(i)*1.0472; vec2 k = vec2(cos(an),sin(an))*px/uRes;
    g += max(textureLod(uTex, vQ+k*18., 4.).rgb-.82,0.) + max(textureLod(uTex, vQ+k*60., 6.).rgb-.82,0.); }
  c += g/12.*.32;
  vec3 hi = max(c-.68, 0.); c = min(c,.68) + .32*(1.-exp(-hi/.32));
  c = mix(c*12.92, 1.055*pow(max(c,1e-5), vec3(1./2.4))-.055, step(.0031308, c));
  c += (hash2(gl_FragCoord.xy+uSeed)-.5)*.018*smoothstep(0.,.12,dot(c,vec3(.4)));
  o = vec4(c, 1.);
}`;
const FS_PICK = `flat in vec2 vId; out vec4 o; void main(){ o = vec4(vId/255., 0., 1.); }`;

/* faint level threads strung behind the blooms */
const VS_STRING = `layout(location=0) in vec4 aL; out vec3 vP; out float vG; void main(){ vec3 P = aL.xyz + sway(aL.xyz); vP = P; vG = aL.w; gl_Position = uVP*vec4(P,1.); }`;
const FS_STRING = `in vec3 vP; in float vG; uniform float uClip, uWeight; out vec4 o; void main(){ if(uClip>.5 && vP.y<0.) discard; o = vec4(mix(vec3(1.,.95,.93), uSkyH*1.35, 1.-uDark)*vG, .2*uWeight); }`;
