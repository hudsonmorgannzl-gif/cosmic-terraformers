// All GLSL. Colours are authored as sRGB hex and converted to linear literals by C().
const lin = v => { v /= 255; return v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4; };
export const C = h => `vec3(${[1, 3, 5].map(i => lin(parseInt(h.slice(i, i + 2), 16)).toFixed(4)).join(',')})`;

export const AGX = /* glsl */`// film-like tone curve (AgX, after Troy Sobotka's design; compact fit): bright colours lose colour the way film does instead of turning neon
vec3 agx(vec3 c){ c=mat3(.842479,.0423282,.0423757,.0784336,.878469,.0784336,.0792237,.0791661,.879143)*max(c,1e-6); c=clamp((log2(max(c,1e-10))+12.47393)/16.5,0.,1.); vec3 a=c*c,b=a*a; c=15.5*b*a-40.14*b*c+31.96*b-6.868*a*c+.4298*a+.1191*c-.00232;
  c=pow(max(c,0.),vec3(1.26)); float l=dot(c,vec3(.2126,.7152,.0722)); c=l+(c-l)*1.22; return clamp(mat3(1.196879,-.0528969,-.0529716,-.0980209,1.151903,-.0980435,-.0990297,-.0989612,1.151074)*c,0.,1.); }
`;
export const COMMON = /* glsl */`
#define PI 3.14159265
uniform sampler2D tNoise; uniform vec3 uCam,uL,uLC,uSunD,uZen,uHor,uGlow,uAmbU,uAmbD; uniform float uTime,uExpo,uFog,uAir,uNight,uCloud,uWater,uWetR,uHaze,uUnder,uStudio,uSat,uHdr;
${AGX}vec3 tone(vec3 c){ c*=uExpo; if(uHdr>.5) return clamp(c,0.,40.);   // finished later by render-post.js
  c=agx(c*1.62); return clamp(mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat),0.,1.); }
vec3 skyBase(vec3 d){ float y=max(d.y,0.); float s=max(dot(d,uSunD),0.); vec3 c=mix(uHor,uZen,1.-exp(-y*mix(3.2,4.6,uAir)));
  float hz=exp(-y*6.); c+=uGlow*(pow(s,5.)*.22*(hz*.8+.2)+pow(s,40.)*.45+pow(s,350.)*.8); return c; }
vec3 fogIt(vec3 c,vec3 P){ vec3 v=P-uCam; float d=length(v); vec3 dir=v/max(d,.001);
  if(uUnder>.5){ vec3 w=mix(${C('#0a4a58')},${C('#06242f')},clamp(-dir.y*.7+.4,0.,1.))*(uAmbU*.8+uLC*.12); return mix(w,c*exp(-d*vec3(.10,.035,.03)),exp(-d*.045)); }
  float hy=exp(-max((P.y+uCam.y)*.5-uWater-10.,0.)*.0035); float f=1.-exp(-d*uFog*mix(.55,1.,hy)); 
  dir.y=max(dir.y,0.)+.015; return mix(c,skyBase(normalize(dir)),f); }
vec3 sat(vec3 c,float k){ return mix(vec3(dot(c,vec3(.25,.65,.10))),c,k); }
float h21(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*37.7); }
vec2 h22(vec2 p){ vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973)); q+=dot(q,q.yzx+33.33); return fract((q.xx+q.yz)*q.zy); }
`;
// terrain height in the vertex stage
export const HEIGHT = /* glsl */`
uniform highp sampler2D tH;
float hRaw(ivec2 p){ p=abs(p); p=2048-abs(2048-p); return texelFetch(tH,p,0).r; }
float hAt(vec2 w){ vec2 g=(w+2048.)*.5; vec2 f=floor(g); ivec2 i=ivec2(f); f=g-f; return mix(mix(hRaw(i),hRaw(i+ivec2(1,0)),f.x),mix(hRaw(i+ivec2(0,1)),hRaw(i+ivec2(1,1)),f.x),f.y); }
`;
// lighting shared by everything that stands in the world
export const LIGHT = /* glsl */`
uniform sampler2D tShA,tShB,tNor,tLife; uniform highp sampler2D tHL; uniform float uShMix,uSea,uShOn; uniform highp sampler2DShadow tS0,tS1; uniform mat4 uS0,uS1; uniform vec3 uTP,uTD,uTC; uniform vec4 uPL[4]; uniform vec3 uPC[4]; uniform float uCave; uniform vec3 uCaveC;
vec2 wuv(vec2 p){ return p/4096.+.5; }
vec2 shUV(vec2 p){ return wuv(p); }
vec2 terrSh(vec2 p){ vec4 a=texture(tShA,shUV(p)),b=texture(tShB,shUV(p)); return mix(a.xy,b.xy,uShMix); }
float cloudSh(vec3 P){ if(uCloud<.02) return 1.; vec2 q=P.xz+uL.xz/max(uL.y,.15)*(700.-P.y); float n=texture(tNoise,q/5200.+uTime*vec2(.0011,.0004)).r*.65+texture(tNoise,q/1700.+uTime*vec2(.0019,.0002)).r*.35; return 1.-.62*smoothstep(1.02-uCloud*.75,1.28-uCloud*.7,n)*smoothstep(.02,.2,uCloud); }
float pcf(highp sampler2DShadow t,vec3 q,float r){ float s=0.;
#ifdef HQ
  float a=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))))*6.283; vec2 e=vec2(cos(a),sin(a))*r,f=vec2(-e.y,e.x);

#ifdef PHONE
  return (texture(t,vec3(q.xy+e,q.z))+texture(t,vec3(q.xy-e,q.z)))*.5;
#endif
  s=texture(t,q)+texture(t,vec3(q.xy+e,q.z))+texture(t,vec3(q.xy-e,q.z))+texture(t,vec3(q.xy+f,q.z))+texture(t,vec3(q.xy-f,q.z)); return s*.2;
#else
  return texture(t,q);
#endif
}
float objSh(vec3 P,vec3 N){ if(uShOn<.5) return 1.; float s=1.; vec3 q=(uS0*vec4(P+N*.035,1.)).xyz; vec2 a=abs(q.xy-.5);
  if(max(a.x,a.y)<.49) s=pcf(tS0,vec3(q.xy,q.z-.0006),.0011);
  else { q=(uS1*vec4(P+N*.16,1.)).xyz; a=abs(q.xy-.5); float m=max(a.x,a.y); if(m<.5) s=mix(pcf(tS1,vec3(q.xy,q.z-.0009),.0011),1.,smoothstep(.42,.5,m)); } return s; }
vec3 torch(vec3 P,vec3 N,vec3 V,vec3 alb,float gl){ vec3 c=vec3(0.); if(uTC.r+uTC.g>.001){ vec3 v=uTP-P; float d=length(v); v/=d; float sp=smoothstep(.72,.97,dot(-v,uTD)); c+=uTC*(alb*max(dot(N,v)*.85+.15,0.)+gl*pow(max(dot(N,normalize(v+V)),0.),30.)*.5)*(sp+.05)/(1.+d*d*.035); }
  for(int i=0;i<4;i++){ if(uPL[i].w<=0.) continue; vec3 v=uPL[i].xyz-P; float d=length(v); v/=max(d,.01); float k=max(1.-d/uPL[i].w,0.); c+=uPC[i]*alb*(max(dot(N,v),0.)*.8+.2)*k*k; } return c; }
// ind = inside a room (no sky light), em = own light
vec3 lit(vec3 P,vec3 N,vec3 alb,float ro,float me,float ao,float ind,float sss){
  vec3 V=normalize(uCam-P); vec2 ts=uStudio>.5?vec2(1.):terrSh(P.xz); float sv=1.;
  if(uStudio<.5){ sv=ts.x*(ind>.5?1.:cloudSh(P)); if(sv>.01&&(sss>0.||dot(N,uL)>0.)) sv*=objSh(P,N); }
  float ug=uCave>.01?smoothstep(1.,3.2,texture(tHL,wuv(P.xz)).r+uSea-P.y)*uCave:0.; sv*=1.-ug; ind=max(ind,ug*.99);   // under the ground: no sun, no sky
  float nl=dot(N,uL); float dl=max(mix(nl,abs(nl)*.6+.25,sss),0.)*sv;
  vec3 H=normalize(V+uL); float nh=max(dot(N,H),0.),nv=max(dot(N,V),.03),a=max(ro*ro,.03),a2=a*a,dn=nh*nh*(a2-1.)+1.; float D=a2/(PI*dn*dn),k=(ro+1.)*(ro+1.)*.125; float G=1./((max(nl,.02)*(1.-k)+k)*(nv*(1.-k)+k)*4.);
  vec3 F0=mix(vec3(.04),alb,me); vec3 F=F0+(1.-F0)*pow(1.-max(dot(V,H),0.),5.); vec3 df=alb*(1.-me);
  vec3 c=uLC*(df*dl+min(D*G,12.)*F*max(nl,0.)*sv);
  vec3 amb=mix(uAmbD,uAmbU,N.y*.5+.5); vec3 R=reflect(-V,N); vec3 env=skyBase(vec3(R.x,max(R.y,0.),R.z)); env=mix(uAmbD*.9,env,smoothstep(-.25,.15,R.y)); env=mix(env,amb,ro*ro);
  vec3 Fa=F0+(max(vec3(1.-ro),F0)-F0)*pow(1.-nv,5.); float open=(1.-ind); 
  c+=(df*amb*mix(.6,1.,ts.y)+env*Fa*smoothstep(0.,.8,ao))*ao*open;
  c+=torch(P,N,V,mix(alb,alb*.4,me),(1.-ro)*.6)*mix(.5,1.,ao)+alb*uCaveC*ug*ao; return c; }
`;
export const LIFE = /* glsl */`
float cover(float c,float n,float w){ return smoothstep(1.-c-w,1.-c+w,n*(1.-2.*w)+w)*smoothstep(0.,.04,c); }
`;
/* ---------------------------------------------------------------- terrain */
export const terrVert = /* glsl */`
precision highp float; ${HEIGHT} uniform vec3 uCam; uniform float uGrid; attribute vec4 iN; varying vec3 vP;
void main(){ vec2 g=position.xz; float s=iN.z/uGrid; vec2 w=iN.xy+g*iN.z; float d=distance(vec3(w.x,hAt(w),w.y),uCam);
  float m=clamp((d/iN.w-.72)/.24,0.,1.); vec2 gi=g*uGrid; vec2 od=fract(gi*.5)*2.; w-=od*s*m; 
  vP=vec3(w.x,hAt(w),w.y); vP.y-=position.y*s*.7; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const TERR = /* glsl */`
#ifdef PHONE
#define GSTEP 5
#else
#define GSTEP 9
#endif
uniform sampler2D tRock,tReg,tGrd,tRkd; uniform vec2 uDune;
vec4 nz(vec2 p,float s){ return texture(tNoise,p/s); }
struct Ter{ vec3 alb; vec3 n; float ro; float ao; float up; };
// bed height for layered rock: warped, and stepped where a fault cuts the cliff (y = how close that fault is)
vec2 beds(vec3 P,vec2 p,vec4 n7,vec4 n9,vec4 n1){ float f=dot(p,vec2(.91,.41))/165.+n9.g*.55+n7.g*.8,i=floor(f),k=fract(f); return vec2(P.y+(fract(sin(i*12.99)*437.5)-.5)*19.+(n7.r-.5)*46.+(n9.r-.5)*13.+(n1.r-.5)*2.4,smoothstep(.035,.0,min(k,1.-k)+(n1.g-.5)*.03)); }
vec3 strata(float h,vec2 p,float can){ float b=texture(tNoise,vec2(h*.0185,.37)).r,f=texture(tNoise,vec2(h*.075,.71+p.x*.0004)).r,m=smoothstep(.38,.62,texture(tNoise,vec2(p.x+p.y,h*2.)/310.).g); m=mix(m,1.,.45+.25*can); float t=b*.62+mix(.5,f,m)*.38; f=mix(.5,f,m);
  vec3 a=mix(${C('#5c2c1f')},${C('#98573a')},smoothstep(.2,.5,t)); a=mix(a,${C('#c08a5f')},smoothstep(.55,.72,t)); a=mix(a,${C('#cfa57c')},smoothstep(.76,.9,t)*(.3+.5*can)); return mix(a,a*vec3(1.02,.88,.78),can*.8)*.92*(.78+.34*f); }
Ter terrain(vec3 P,vec3 Ng,float dist){ Ter o; vec2 p=P.xz; float sl=1.-Ng.y; vec2 q=vec2(p.x*.8+p.y*.6,p.y*.8-p.x*.6);
  vec4 n7=nz(p,1370.),n9=nz(q,173.),n1=nz(p+n9.xy*4.,23.),nm=nz(q,3.1); float nearK=smoothstep(70.,14.,dist),midK=smoothstep(420.,60.,dist);
  vec4 rk=texture(tRock,q/5.3),rf=texture(tRock,p/1.9); 
  vec2 uv=wuv(p); vec4 rg=texture(tReg,uv+(n9.xy-.5)*.03+(n1.xy-.5)*.007); float ice=rg.r,vol=rg.g,snd=rg.b,can=rg.a;
  float dn=smoothstep(.60,.70,snd+(n1.r-.5)*.05)*(1.-smoothstep(.02,.2,ice+vol));   // true dune country
  float rocky=smoothstep(.10,.30,sl+(n1.g-.5)*.14*(1.-dn)-snd*.05+can*.03-dn*.22); 
  vec3 sand=mix(${C('#ad6a43')},${C('#cb9462')},smoothstep(.25,.8,n7.r*.6+n9.r*.4)); sand=mix(sand,${C('#8f4e33')},smoothstep(.62,.9,n9.g*.6+n7.g*.4)*(1.-snd*.7));
  vec3 grit=mix(${C('#7c4530')},${C('#9d6345')},n1.r); vec3 c=mix(grit,sand,clamp(snd*.7+.15+(n1.r-.5)*1.1,0.,1.));
  c=mix(c,${C('#dfc09a')},smoothstep(.80,.95,n7.g*.6+n9.r*.4)*.4*(1.-vol));
  float slip=dn*smoothstep(.055,.105,sl+(n9.r-.5)*.012); c=mix(c,mix(${C('#b57f50')},${C('#d3a578')},n9.r*.6+n7.r*.4)*mix(1.,.90,slip),dn*.93);
  vec3 roc=c; vec2 bd=vec2(P.y,0.); if(rocky>.01){ bd=beds(P,p,n7,n9,n1); roc=strata(bd.x,p,can)*(1.-.45*bd.y); roc=mix(mix(${C('#8a5a42')},${C('#a87a5a')},n9.r)*(.8+.4*n1.g),roc,smoothstep(.14,.40,sl)); roc=mix(roc,mix(${C('#7b6a5e')},${C('#a08672')},n9.r),(1.-can)*(1.-snd)*.35); }
  vec3 bas=mix(${C('#262021')},${C('#4a3a34')},n1.r*.7+n9.g*.3); bas=mix(bas,${C('#a88b32')},smoothstep(.80,.97,n9.g*.55+n1.g*.45)*.55); vec3 lav=bas; if(vol*rocky>.01){ // lava flows of uneven thickness, columns inside the thick ones, rubble between them, ash washed down over all
    float side=abs(Ng.x)>abs(Ng.z)?p.y:p.x; float fl=texture(tNoise,vec2(bd.x*.0075,.23)).r*.75+texture(tNoise,vec2(side*.004,bd.x*.021)).g*.25; float thick=smoothstep(.44,.54,fl+(n1.r-.5)*.07);
    vec4 col=texture(tRock,vec2(side/9.+n1.r*.10,bd.x/85.)); float ash=nz(vec2(side*3.1+n9.r*40.,P.y*.34),70.).r; 
    lav=mix(${C('#4a3d38')}*(.62+.75*nm.r),mix(${C('#231f21')},${C('#3f3633')},n1.g*.6+n9.r*.4)*(1.-.55*col.g*midK),thick); lav=mix(lav,${C('#57302a')},smoothstep(.10,.0,abs(fl-.47))*.45*n9.g);
    lav=mix(lav,${C('#5a4f49')}*(.7+.6*nm.g),smoothstep(.46,.92,ash*.8+(.34-sl)*1.1+(n1.r-.5)*.5+(n9.g-.5)*.4)*.70)*(1.-.5*bd.y); }
  c*=.80; roc*=.90; c=mix(c,bas,vol); roc=mix(roc,lav,vol);
  vec3 snow=mix(${C('#bcd3df')},${C('#eef3f4')},n1.r*.6+n9.r*.4); vec3 blue=mix(${C('#5f9cba')},${C('#b9dbe6')},n9.g); float bi=0.; vec2 wr=vec2(dot(p,vec2(.86,.51)),dot(p,vec2(-.51,.86))); vec4 dr=vec4(.5); // bare ice shows where the wind has swept the snow into long drifts
  if(ice>.05){ dr=texture(tNoise,vec2(wr.x/61.,wr.y/19.)+n9.xy*.12); vec4 dr2=texture(tNoise,vec2(wr.x/15.,wr.y/3.9)+n1.xy*.05); bi=smoothstep(.60,.44,dr.r*.62+dr2.r*.38*midK+.19*(1.-midK)+sl*1.4-(n9.g-.5)*.25); snow*=.90+.13*dr2.g; dr=mix(dr,dr2,.5*midK); }
  snow=mix(snow,blue*.8,bi*.9); snow=mix(snow,${C('#c9a283')},smoothstep(.6,.9,n7.r*.5+n1.r*.5)*.45*(1.-uAir));
  float iceK=smoothstep(.35,.6,ice+(n1.r-.5)*.35+(n9.g-.5)*.2); vec3 cli=snow; if(iceK*rocky>.01) { float ib=texture(tNoise,vec2(bd.x*.017,.2)).r,ip=n9.g*.55+n1.r*.45; cli=mix(${C('#6a98b1')},${C('#d5e2e7')},smoothstep(.22,.72,ib*.38+ip*.62+.08)); cli=mix(cli,${C('#dfe8ea')},smoothstep(.5,.75,n7.g*.5+ip*.5)*.6)*(1.-.35*bd.y); }
  c=mix(c,snow,iceK); roc=mix(roc,cli,iceK*.85);
  c=mix(c,roc,rocky);
  // broad darks and lights so the middle distance is never one flat tone
  c*=mix(.76+.27*n9.g+.20*n1.r,.93+.14*n9.g,dn); c*=mix(1.,mix(.84+.32*nm.r,.97+.06*nm.r,dn),midK);
  // surface relief: ripples on sand, stones on grit, cracks on rock
  float flatK=smoothstep(.12,.02,sl); vec2 nd=((n1.ba-.5)*.5+(nm.ba-.5)*.55*midK)*(1.-dn*.8); float cd=1.-dn*.88;
#ifdef HQ
  float soft=1.-.80*smoothstep(34.,9.,dist);
#else
  float soft=1.;
#endif

  float rip=snd*flatK*(1.-iceK)*(1.-vol)*smoothstep(.3,.6,n9.r)*(1.-dn); 
  if(dn>.01){ // dunes: hand-wide ripples and long low swells, both lying across the wind, steep on the lee side; none where sand slides
    float ph=dot(p,uDune)*13.+n1.r*7.+nm.r*1.8,s1=sin(ph),k1=dn*smoothstep(40.,5.,dist)*smoothstep(.12,.55,n1.g+(n9.r-.5)*.5)*(1.-slip*.85),a1=ph+.65*s1; nd+=uDune*cos(a1)*.34*k1; c*=1.+(.075*sin(a1)-.02)*k1;
    float p2=dot(p,uDune)*.95+n9.r*9.+n1.r*2.2,k2=dn*smoothstep(420.,60.,dist)*smoothstep(.25,.6,n9.g)*(1.-slip),a2=p2+.7*sin(p2); nd+=uDune*cos(a2)*.17*k2; c*=1.+.045*sin(a2)*k2;
    // sand sliding down the lee face in thin tongues
    if(slip>.01){ vec2 dv=normalize(Ng.xz+1e-4); float tg=nz(vec2(dot(p,vec2(-dv.y,dv.x))*2.6,dot(p,dv)*.22),17.).r; c*=1.+(tg-.5)*.22*slip*midK; }
    #ifndef PHONE
    vec2 gs=floor(p*90.); float sp=h21(gs); c+=c*step(.9975,sp)*pow(max(dot(normalize(vec3(h22(gs)-.5,.7).xzy),normalize(uL+normalize(uCam-P))),0.),24.)*1.1*dn*smoothstep(9.,2.,dist);
    #endif
  }
  if(rip>.01){ vec2 wd=vec2(.86,.51); float ph=dot(p,wd)*9.+n1.r*16.+nm.r*2.2; float f1=smoothstep(26.,5.,dist); nd-=wd*cos(ph)*.24*rip*f1; c*=1.+.09*sin(ph)*rip*f1; float p2=dot(p,vec2(.72,.69))*.75+n9.r*24.+n1.r*3.; nd-=vec2(.72,.69)*cos(p2)*.13*rip*midK; }
  float st=rk.r*(1.-rip)*cd*(1.-iceK*.8)*(1.-rocky); nd+=(rk.ba-.5)*1.0*soft*nearK*cd*(1.-rip*.9)*(1.-iceK*.6); nd+=(rf.ba-.5)*.7*soft*cd*smoothstep(16.,3.,dist)*(1.-rip*.7)*(1.-iceK*.8); c*=1.+(st-.12)*.55*nearK*soft; c*=1.-rf.g*.10*nearK*cd; c=mix(c,c*(.78+.55*rf.r),nearK*.8*cd*(1.-iceK*.8)*soft); { vec4 nf=nz(q,.63); float vk=smoothstep(14.,2.,dist)*(1.-rocky); nd+=(nf.ba-.5)*.5*vk*soft; 
#ifdef HQ
  c*=1.+(nf.r-.5)*.12*vk;
#else
  c*=1.+(nf.r-.5)*.38*vk;
#endif
  
#ifdef PHONE
  vec4 nl=n1;
#else
  vec4 nl=nz(p,8.7);
#endif
  nd+=(nl.ba-.5)*.55*midK*(1.-rip*.6)*cd; c*=mix(1.,.90+.2*nl.g,cd); }
  float gAo=1.;
#ifdef HQ
  if(dist<42.){ // fine gravel and grain. Within a few metres it is ray-stepped, so stones stand up and hide what is behind them
    float nk=smoothstep(42.,12.,dist)*(1.-iceK*.75)*(1.-rocky*.7)*(1.-dn*.80),dk=smoothstep(8.,2.5,dist)*(1.-rip*.6)*(1.-dn); vec2 g1=p/1.55,g2=q/5.6+.31; vec3 v=normalize(uCam-P); vec2 st2=-v.xz/max(v.y,.3)*.055/1.55*dk; vec2 dx=dFdx(g1),dy=dFdy(g1); float hh=0.;
    if(dk>.01){ float lay=1.; vec2 o2=vec2(0.); for(int i=0;i<GSTEP;i++){ hh=textureGrad(tGrd,g1+o2,dx,dy).r; if(hh>=lay) break; lay-=1./float(GSTEP); o2+=st2/float(GSTEP); } g1+=o2; }
    vec4 a=textureGrad(tGrd,g1,dx,dy),b=texture(tGrd,g2); float sel=smoothstep(.35,.65,n1.g+(nm.r-.5)*.6); float cov=mix(1.,.45,rip)*mix(.65,1.,sel);
    nd-=((a.ba-.5)*2.3*cov+(b.ba-.5)*1.7)*nk; c*=mix(1.,(.46+1.05*a.r*cov+.26*(1.-cov))*(.64+.70*a.g),nk);
    { float sm=smoothstep(.27,.40,b.r)*nk*mix(1.,.5,rip),rim=smoothstep(.10,.24,b.r)*(1.-smoothstep(.27,.36,b.r)); c*=1.-.28*rim*nk; c=mix(c,mix(${C('#57392d')},${C('#a5866c')},b.g)*(.45+.85*b.r)*mix(vec3(1.),vec3(.5,.46,.48),vol),sm*(1.-iceK)*.85); } /* fist-sized stones, each its own colour, dark where they meet the ground */
    { vec2 cw=(n1.ba-.5)*.5+(nm.ba-.5)*.22; float ck=max(smoothstep(.35,.85,texture(tRock,p/6.1+cw).g),smoothstep(.45,.9,texture(tRock,q/2.3+cw).g)*.75)*smoothstep(.50,.66,n9.r*.5+n1.g*.5)*flatK*(1.-snd*.6)*(1.-iceK)*(1.-dn)*(1.-rocky)*smoothstep(30.,8.,dist)*(1.-.6*a.r); c*=1.-.62*ck; gAo*=1.; c=mix(c,c*vec3(1.05,.98,.92),ck); } /* dried crust, split into plates */ c=mix(c,c*vec3(.86,.93,1.10),smoothstep(.62,.8,a.g)*a.r*nk*.8); gAo=mix(1.,smoothstep(-.14,.34,a.r+.2*(1.-cov)),nk*.7); }
#endif
  if(iceK>.01){ float fl=bi*iceK*(1.-rocky*.6); vec3 v=normalize(uCam-P); vec2 pz=-v.xz/max(v.y,.22); float dk=smoothstep(45.,6.,dist); // cracks: pale planes at the surface, the same net seen again deeper down, bubbles between
    float c1=texture(tRock,p/33.+n1.xy*.012).g,c2=texture(tRock,(p+pz*.16*dk)/14.+.37).g,c3=texture(tRock,(p+pz*.5*dk)/47.+.11).g; vec4 dp=nz(p+pz*.8*dk,13.); c=mix(c,mix(${C('#2c5a73')},${C('#6d9db2')},dp.r),fl*(.30+.30*dp.g)*(.45+.55*midK)); c=mix(c,${C('#274f66')},c3*fl*.55*midK); c=mix(c,${C('#c4dbe3')},max(c1*.8,c2*.45*dk)*fl*midK); c+=smoothstep(.80,.92,nz(p+pz*.25*dk,.9).g)*fl*dk*.10; nd+=(dr.ba-.5)*vec2(1.3,1.3)*iceK*(1.-bi)*(1.-rocky)*midK; nd*=1.-.55*fl; }
  vec3 n=Ng; n.xz-=nd*mix(1.,.45,iceK*.8)*(.6+sl);
  if(rocky>.02){ // side projections on steep ground
    vec3 w=abs(Ng); w.xz*=w.xz; vec2 sx=vec2(P.z,P.y*1.6),sz=vec2(P.x,P.y*1.6); vec4 a=texture(tRock,sx/11.),b=texture(tRock,sz/11.),e=nz(sx,6.3),f=nz(sz,6.3); float t=w.x/(w.x+w.z+.001);
#ifdef PHONE
    vec4 e2=e,f2=f;
#else
    vec4 e2=nz(sx,31.),f2=nz(sz,31.);
#endif
    vec4 r=mix(b,a,t),s=mix(f,e,t),s2=mix(f2,e2,t);
    vec3 g=vec3((1.-t)*((r.b-.5)*.9+(s.b-.5)*1.1+(s2.b-.5)*1.2),(r.a-.5)*.9+(s.a-.5)*1.3+(s2.a-.5)*1.4,t*((r.b-.5)*.9+(s.b-.5)*1.1+(s2.b-.5)*1.2)); n-=g*rocky*mix(.35,1.05,midK); c*=mix(1.,(1.-.45*r.g)*(.72+.42*s.g+.2*s2.r),rocky*mix(.6,1.,midK));
#ifdef HQ
    if(dist<60.){ vec4 a3=mix(texture(tRkd,sz/2.3),texture(tRkd,sx/2.3),t); float k=rocky*smoothstep(60.,12.,dist); n-=vec3((1.-t)*(a3.b-.5),a3.a-.5,t*(a3.b-.5))*1.5*k; c*=mix(1.,.52+.8*a3.r,k); }
#endif
  }
  o.ro=mix(.94,.30,iceK*bi*(1.-rocky*.5))-vol*.12; o.ao=(1.-rf.g*.15*nearK)*gAo;
  // life
  vec4 L=texture(tLife,uv); float up=smoothstep(.36,.10,sl); vec3 no=vec3(n1.r*.45+nm.r*.3+n9.r*.25,n1.g*.5+nm.g*.5,nm.r);
  float mo=cover(L.r*(.3+.7*up),clamp(no.x*.75+(1.-st)*.12+sl*.4+.06,0.,1.),.12); vec3 mc=mix(${C('#2f4042')},${C('#66756f')},no.y*.7+rf.r*.3); mc=mix(mc,${C('#543b4e')},smoothstep(.45,.75,n9.r)*.75); c=mix(c,mc*(.75+.5*nm.r),mo*.88);
  float gr=cover(L.g*up,no.x,.14); vec3 gc=mix(${C('#3f5557')},${C('#75777a')},n1.r*.6+n9.g*.5); gc=mix(gc,${C('#6a4a5c')},smoothstep(.48,.72,nz(p,61.).r)*.8); gc=mix(gc,${C('#36494f')},L.b*.5); c=mix(c,gc*(.40+.45*nm.r+.15*n1.g)*mix(.62,.92,smoothstep(20.,110.,dist)),gr*.92); n=mix(n,Ng,(mo*.3+gr*.35)); o.up=gr;
  // water line and rain
  float dh=P.y-uWater; float wl=uWater>-900.?smoothstep(1.5+n1.r*1.4,.1,dh):0.; float wet=max(max(wl,uWetR*.65),L.a*.5); c*=mix(1.,.48,wet*(1.-iceK*.5)); o.ro=mix(o.ro,.42,wet*.8); float pud=uWetR*flatK*smoothstep(.62,.72,n1.g*.55+(1.-nm.r)*.2+.25*n9.r)*(1.-rocky)*(1.-gr*.6); o.ro=mix(o.ro,.07,pud); c*=1.-.35*pud; n=mix(n,vec3(0,1,0),pud*.92);
  if(dh<0.&&uWater>-900.){ c=mix(c,c*vec3(.55,.8,.75),.7); float ca=texture(tRock,p/3.7+uTime*.03).g*texture(tRock,q/4.9-uTime*.025).g; c+=c*ca*6.*exp(dh*.25)*uAir; }
  o.alb=max(sat(c,.74),0.); o.n=normalize(n); return o; }
`;
export const terrFrag = /* glsl */`
precision highp float; ${COMMON}${LIGHT}${LIFE}${TERR} varying vec3 vP; uniform sampler2D tCave; uniform vec3 uCaveR;
void main(){ float rim=1.; if(uCaveR.z>0.){ vec2 q=(vP.xz-uCaveR.xy)/uCaveR.z; if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.){ float k=texture(tCave,q).r; if(k<.5) discard; rim=smoothstep(.49,.72,k)*.5+.5; } } vec2 uv=wuv(vP.xz); vec2 nr=(texture(tNor,uv).rg*2.-1.)*1.004; vec2 t=mod(floor(uv),2.); nr*=1.-2.*t; vec3 Ng=vec3(nr.x,sqrt(max(1.-dot(nr,nr),.02)),nr.y); float d=distance(vP,uCam);
  Ter T=terrain(vP,Ng,d); T.ao*=rim; T.alb*=rim; vec3 c=lit(vP,T.n,T.alb,T.ro,0.,T.ao,0.,0.); gl_FragColor=vec4(tone(fogIt(c,vP)),1.); }`;
/* ---------------------------------------------------------------- baked terrain shadow (r) and occlusion (g) */
export const bakeFrag = /* glsl */`
precision highp float; uniform highp sampler2D tHL; uniform vec3 uL; varying vec2 vUv;
float H(vec2 u,float l){ return textureLod(tHL,u,l).r; }
void main(){ float h=H(vUv,0.)+.35; vec2 d=normalize(uL.xz+1e-4); float tn=max(uL.y,.02)/max(length(uL.xz),.02),t=7.,o=-9.; 
  t+=4.*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
  for(int i=0;i<42;i++){ float hh=H(vUv+d*t/4096.,clamp(log2(t*.012),0.,4.)); o=max(o,(hh-h-t*tn)/(t*.05+1.)); t*=1.13; if(t>1500.) break; }
  float c=0.,w=.3; for(int l=1;l<8;l++){ float s=exp2(float(l))*4.; c+=w*clamp((h-H(vUv,float(l)))/s*3.,-1.,1.); w*=.9; }
  gl_FragColor=vec4(1.-smoothstep(-.35,.5,o),clamp(.72+c*.6,.12,1.),0.,1.); }`;
/* ---------------------------------------------------------------- sky */
export const skyVert = /* glsl */`varying vec3 vD; void main(){ vD=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
export const skyFrag = /* glsl */`
precision highp float; ${COMMON} varying vec3 vD; uniform vec3 uMoonA,uMoonB; uniform float uStorm,uFlash,uAur;
float cl(vec2 p){ vec2 w=uTime*vec2(.0011,.0004); float a=texture(tNoise,p/7.4+w).r,b=texture(tNoise,p/2.45+w*2.1).r; 
#ifdef HQ
  float e=texture(tNoise,p/.83+w*4.).r,f=texture(tNoise,p/.29+w*7.).r; return a*.55+b*.27+e*.12+f*.06;
#else
  return a*.62+b*.38;
#endif
}
void moon(inout vec3 c,vec3 d,vec3 m,float r,vec3 col){ float k=dot(d,m); if(k<.9) return; vec3 u=normalize(cross(m,vec3(0.1,1,0))),v=cross(u,m); vec2 q=vec2(dot(d,u),dot(d,v))/r; float l=length(q); if(l<1.){ vec3 n=normalize(u*q.x+v*q.y-m*sqrt(1.-l*l)); float t=texture(tNoise,q*.16+m.xz).g*.5+texture(tNoise,q*.5).r*.3+.35; float s=max(dot(n,uSunD),0.); c=mix(c,c*.25+col*t*(s*1.2+.012),smoothstep(1.,.95,l)*(1.-.45*(1.-uNight))); } }
#ifdef PHONE
#define CST 3
#define CPX .030
#else
#define CST 7
#define CPX .085
#endif
float cl2(vec2 p){ vec2 w=uTime*vec2(.0011,.0004); return texture(tNoise,p/7.4+w).r*.62+texture(tNoise,p/2.45+w*2.1).r*.38; }
// stepped from the flat base up to the crown, so clouds have undersides, sides and lit tops
vec4 cumulus(vec2 p,vec3 d,out float n0){ float lo=1.02-uCloud*.72,T=1.;
#ifdef PHONE
  float j=.5;
#else
  float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584))));
#endif
  vec3 C=vec3(0.); vec2 sl=uL.xz/(uL.y+.35)*.13; float sd=max(dot(d,uL),0.),fw=.30*pow(sd,8.)*(1.-.7*uNight)+1.5*pow(sd,60.)*(1.-.6*uNight); n0=0.;
  for(int i=0;i<CST;i++){ float h=(float(i)+j)/float(CST); vec2 q=p*(1.+h*CPX); float n=cl(q); n0=max(n0,n); float dn=max(smoothstep(lo+h*h*.24,lo+.10+h*.29,n),uStorm*.8); if(dn<.004) continue; float th=max(cl2(q+sl)-lo-h*.12,0.)*6.5; float a=1.-exp(-dn*9./float(CST)); vec3 li=uLC*(.05+(.50+fw)*exp(-th)*(.30+.70*h)+.10*(1.-dn))+uAmbU*(.52+.36*h); C+=li*a*T; T*=1.-a; if(T<.03) break; }
  return vec4(C/max(1.-T,.001),1.-T); }
void main(){ vec3 d=normalize(vD); vec3 dd=normalize(vec3(d.x,max(d.y,0.),d.z)); vec3 c=skyBase(dd);
  float nk=uNight*smoothstep(-.02,.22,d.y)*(1.-uHaze*.75);
  if(nk>.01){ vec3 a=abs(d); vec2 q=a.y>a.x&&a.y>a.z?d.xz/a.y:a.x>a.z?d.yz/a.x+7.:d.xy/a.z+17.; vec3 st=vec3(0.); for(int i=0;i<2;i++){ float s=i==0?95.:210.; vec2 g=q*s,id=floor(g); vec2 r=h22(id+float(i)*71.); float b=h21(id+3.3); float k=step(i==0?.90:.84,b); vec2 f=fract(g)-.25-r*.5; float tw=.75+.25*sin(uTime*2.+b*90.); st+=k*tw*mix(vec3(1.,.75,.5),vec3(.65,.8,1.),r.x)*smoothstep(.16,.0,length(f))*pow((b-.82)*5.6,3.)*(i==0?3.2:.8); }
    float mq=dot(d,normalize(vec3(.5,.35,-.8))); float mw=texture(tNoise,d.xz*.35+d.y*.2).r*.6+texture(tNoise,d.xz*1.1-d.y*.6).g*.4; st+=vec3(.052,.056,.074)*(exp(-pow(mq*4.4+(mw-.5)*.9,2.))*smoothstep(.30,.80,mw)*.62+.07)*(1.-.6*exp(-pow((mq+.03)*15.+(mw-.5)*5.,2.))); 
    if(uAur>.01){ float x=d.x/max(d.y+.2,.2)*1.3; float w=texture(tNoise,vec2(x*.12+uTime*.004,.3)).r; float cu=exp(-pow((d.z/max(d.y+.2,.2)+1.4+w*1.6),2.)*5.); st+=vec3(.08,.5,.34)*cu*texture(tNoise,vec2(x*.7+uTime*.01,.6)).r*uAur*.55; }
    c+=st*nk; }
  moon(c,d,uMoonA,.042,vec3(.85,.72,.6)); moon(c,d,uMoonB,.019,vec3(.75,.78,.85));
  float s=dot(d,uSunD); float disc=smoothstep(.99972,.99984,s); 
  if(uCloud>.01||uHaze>.01){ float y=max(d.y,0.); vec2 p=d.xz/(y+.11)*1.0+uCam.xz*.00012;
    if(uCloud>.01&&d.y>-.01){ float n; vec4 cu=cumulus(p,d,n); float a=cu.a; vec3 li=mix(cu.rgb,(uAmbU*.75+uLC*.2)*(.45+.95*(1.-n)),uStorm*.9); li+=uFlash*vec3(.8,.85,1.)*(.3+n); float fd=smoothstep(.0,.16,d.y);
      vec4 wv=texture(tNoise,p*.043+uTime*.0002); vec2 c0=p*.21+(wv.ba-.5)*.10; float fb=texture(tNoise,vec2(dot(c0,vec2(.86,.51))*.42,dot(c0,vec2(-.51,.86))*1.05)).r*.6+texture(tNoise,vec2(dot(c0,vec2(.80,.60))*.9,dot(c0,vec2(-.60,.80))*3.1)).r*.4; float ci=smoothstep(.50,.86,wv.r)*smoothstep(.38,.86,fb)*uCloud*.42*fd*(1.-.85*uNight); c=mix(c,uLC*.30+uAmbU*.62,ci);
      c=mix(c,mix(c,li,.25+.75*fd),a*fd*.97); disc*=1.-a; }
    if(uHaze>.01){ float du=texture(tNoise,vec2(atan(d.x,d.z)*.32+uTime*.0012,d.y*1.1)).r; c=mix(c,c*(.8+.4*du),uHaze*exp(-y*3.)); } }
  c+=uGlow*disc*30.*step(.0,uSunD.y+.02)*mix(1.,.5,uHaze);
  if(d.y<0.) c=mix(c,skyBase(vec3(d.x,.015,d.z)),smoothstep(0.,-.02,d.y));
  if(uUnder>.5) c=mix(${C('#0d6476')},${C('#06242f')},clamp(.5-d.y,0.,1.))*(uAmbU*.8+uLC*.12);
  c+=(h21(gl_FragCoord.xy)-.5)*.004; gl_FragColor=vec4(tone(c),1.); }`;
/* ---------------------------------------------------------------- water */
export const waterVert = /* glsl */`uniform float uWater; uniform vec3 uCam; varying vec3 vP; void main(){ vP=vec3(position.x+uCam.x,uWater,position.z+uCam.z); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const waterFrag = /* glsl */`
precision highp float; ${COMMON}${LIGHT} varying vec3 vP; uniform float uRain,uFrz,uHdr2; uniform sampler2D tScn; uniform vec4 uScn; uniform mat4 uVP;
vec4 scr(vec3 w){ vec4 c=uVP*vec4(w,1.); return vec4(c.xy/c.w*.5+.5,c.w,0.); }
void main(){ vec2 p=vP.xz; vec2 uv=wuv(p); float h=texture(tHL,uv).r+uSea; float dep=uWater-h; float dist=distance(vP,uCam); if(dep<-.4-dist*.004) discard;
  vec2 w=(texture(tNoise,p/7.3+uTime*vec2(.021,.013)).ba-.5)+(texture(tNoise,p.yx/3.1+uTime*vec2(-.03,.024)).ba-.5)*.8; vec2 wb=(texture(tNoise,p/61.+uTime*vec2(.008,.005)).ba-.5)*1.4; float fa=smoothstep(900.,20.,dist); vec2 nn=w*.16*mix(.35,1.,fa)+wb*.12;
  if(uRain>.05&&dist<30.){ vec2 g=p*3.; vec2 id=floor(g); vec2 r=h22(id); float t=fract(uTime*1.3+r.x*7.); vec2 f=fract(g)-.5-(r-.5)*.4; float l=length(f); nn+=f/max(l,.01)*sin((l-t*.5)*50.)*smoothstep(.12,0.,abs(l-t*.5))*(1.-t)*.5*uRain; }
  vec3 N=normalize(vec3(nn.x,1.,nn.y)),V=normalize(uCam-vP); bool un=uUnder>.5; if(un) V.y=abs(V.y); float nv=max(dot(N,V),.02); float F=.02+.98*pow(1.-nv,5.);
  float g=length(texture(tNor,uv).rg*2.-1.)+.02; float sd=dep/g; vec2 ts=terrSh(p); float sv=ts.x*cloudSh(vP)*objSh(vP,vec3(0,1,0));
  vec3 R=reflect(-V,N); R.y=abs(R.y)+.01; R=normalize(R); vec3 rf=skyBase(R);
#ifdef HQ
  { vec3 Rm=reflect(-V,normalize(vec3(nn.x*.3,1.,nn.y*.3))); Rm.y=abs(Rm.y)+.004; float t=6.; float hit=0.; vec3 q; for(int i=0;i<13;i++){ q=vP+Rm*t; float hh=textureLod(tHL,wuv(q.xz),clamp(log2(t*.03),0.,4.)).r+uSea; if(hh>q.y){ hit=1.; break; } t*=1.42; } if(hit>.5){ float hh=clamp((q.y-uWater)*.02,0.,1.); vec4 L=texture(tLife,wuv(q.xz)); vec3 g0=mix(${C('#7a4530')},${C('#4d5c2c')},max(L.r*.7,L.g)); rf=mix(fogIt(g0*(uLC*.35*terrSh(q.xz).x+uAmbU*.7),q),rf,smoothstep(300.,900.,t)*.5); } }
#endif
  { vec2 cp=R.xz/(R.y+.11)+uCam.xz*.00012; float n=texture(tNoise,cp/7.4+uTime*vec2(.0011,.0004)).r*.62+texture(tNoise,cp/2.45).r*.38; rf=mix(rf,uLC*.3+uAmbU*.6,smoothstep(1.02-uCloud*.72,1.3-uCloud*.72,n)*.55*smoothstep(.02,.2,R.y)*smoothstep(.02,.1,uCloud)); }
#ifdef HQ
  if(uScn.z>.5&&!un&&dist<1400.){ vec3 Rm=reflect(-V,normalize(vec3(nn.x*.55,1.,nn.y*.55))); Rm.y=max(Rm.y,.012); Rm=normalize(Rm); float t=.35+dist*.012,pt=0.; float j=fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))); t*=1.+j*.35; float ok=0.; vec2 hu=vec2(0.);
    for(int i=0;i<26;i++){ vec4 s=scr(vP+Rm*t); if(s.z<.1||s.x<0.||s.x>1.||s.y>1.||s.y<0.) break; float z=textureLod(tScn,s.xy,0.).a; if(z<s.z&&z>s.z-(t-pt)*1.6-.6){ float a=pt,b=t; for(int k=0;k<5;k++){ float m=(a+b)*.5; vec4 q=scr(vP+Rm*m); if(textureLod(tScn,q.xy,0.).a<q.z) b=m; else a=m; } hu=scr(vP+Rm*b).xy; ok=1.; break; } pt=t; t*=1.27; }
    if(ok<.5){ vec4 s=scr(vP+Rm*4000.); if(s.z>.1&&all(greaterThan(s.xy,vec2(0.)))&&all(lessThan(s.xy,vec2(1.)))&&textureLod(tScn,s.xy,0.).a>5000.){ hu=s.xy; ok=1.; } }
    if(ok>.5){ vec2 e=smoothstep(vec2(0.),vec2(.10),hu)*smoothstep(vec2(0.),vec2(.06),1.-hu); rf=mix(rf,min(textureLod(tScn,hu,0.).rgb/uExpo,vec3(12.)),e.x*e.y); } }
#endif
  vec3 li=uAmbU*.8+uLC*max(uL.y,0.)*.5*sv; vec3 body=mix(${C('#4a7a70')},${C('#1c4350')},smoothstep(.3,5.,dep)); body=mix(body,${C('#06263b')},smoothstep(5.,30.,dep)); body*=li;
  float a=1.-exp(-max(dep,0.)*.55); a=mix(a,1.,smoothstep(150.,900.,dist)*.6); 
  vec3 H=normalize(V+uL); float sp=pow(max(dot(N,H),0.),420.)*7.+pow(max(dot(N,H),0.),60.)*.12; vec3 c=mix(body*a,rf,F); float al=mix(a,1.,F);
#ifdef HQ
  if(uScn.z>.5&&!un){ vec2 su=gl_FragCoord.xy*uScn.xy; float me=scr(vP).z; vec2 o=nn*vec2(.55,.8)/(1.+dist*.12)*smoothstep(0.,1.2,dep); vec4 s=textureLod(tScn,su+o,0.); if(s.a<me) s=textureLod(tScn,su,0.); float L=clamp((s.a-me),0.,60.)*(1.+.0*dist); vec3 T=exp(-L*vec3(.62,.17,.13)); vec3 wat=mix(${C('#4b7d70')},${C('#143c49')},smoothstep(.5,9.,L))*li; vec3 bed=s.rgb/uExpo; c=mix(bed*T+wat*(1.-T)*.85,rf,F); al=1.; }
#endif
  c+=uLC*sp*sv*step(0.,uL.y);
  float n4=texture(tNoise,p/2.1+uTime*.01).g,n5=texture(tNoise,p/9.).r; float ph=sd*1.3+uTime*.7+n5*7.; float fo=smoothstep(.75,1.,sin(ph)*.5+.5)*smoothstep(3.2,.3,sd)*.7+smoothstep(.45,.05,dep+(n5-.5)*.25)*.8; fo*=smoothstep(.35,.75,n4)*smoothstep(500.,60.,dist); fo*=.42*smoothstep(.30,.62,texture(tNoise,p/.83-uTime*.02).r); c=mix(c,vec3(.78,.82,.80)*li,fo); al=max(al,fo);
  if(uFrz>.01){ float cr=texture(tNoise,p/17.).g; float ic=smoothstep(1.-uFrz-.1,1.-uFrz+.1,texture(tNoise,p/90.).r*.7+n5*.3)*uFrz; vec3 ii=mix(${C('#a9c6d2')},${C('#e6eff1')},n5)*(1.-.35*smoothstep(.85,.97,cr))*(uAmbU+uLC*uL.y*.6*sv); c=mix(c,ii,ic); al=mix(al,1.,ic); }
  if(un){ c=mix(rf*.5,body*1.6,.6)+uLC*pow(max(dot(-V*vec3(1,-1,1),uL),0.),60.)*.7; al=.9; }
  float e=smoothstep(-.02,.06,dep); vec3 f=fogIt(c/max(al,.02),vP); gl_FragColor=vec4(tone(f)*al*e,al*e); }`;
/* ---------------------------------------------------------------- objects: machines, minerals, rocks, animals */
export const OBJV = /* glsl */`
attribute vec4 aCol,aMat,aFx,aAn; attribute vec3 aPv; attribute vec4 iA,iB; attribute vec3 iC;
varying vec3 vP,vN,vO,vON; varying vec4 vC,vM,vF; varying vec4 vI; uniform float uTime,uGrow,uViewM;
#ifdef BODY
uniform vec4 uLgL,uLgR; uniform vec3 uArm;
#endif
vec3 rx(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);} vec3 ry(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);} vec3 rz(vec3 p,float a){float c=cos(a),s=sin(a);return vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
void place(out vec3 W,out vec3 Nn){ vec3 p=position,n=normal; float on=iB.y,t=uTime*aAn.y+iB.z*6.283; int k=int(aAn.x+.5);
  if(k==1){ float a=uTime*aAn.y*on; p=ry(p-aPv,a)+aPv; n=ry(n,a); } else if(k==2){ float a=uTime*aAn.y*on; p=rz(p-aPv,a)+aPv; n=rz(n,a); }
  else if(k==3) p.y+=sin(t)*aAn.z*on; else if(k==4){ float a=sin(t)*aAn.z*on; p=rx(p-aPv,a)+aPv; n=rx(n,a); } else if(k==5){ float a=uTime*aAn.y*on; p=rx(p-aPv,a)+aPv; n=rx(n,a); }
  else if(k==6) p.y+=(abs(fract(t*.159)*2.-1.)-1.)*aAn.z*on; else if(k==7){ float w=max(iB.y,0.),f=iC.z*aAn.y+aAn.w,a=sin(f)*aAn.z*w; vec3 q=p-aPv; float up=max(-cos(f),0.); q.y*=1.+clamp(aAn.z*2.2,0.,1.)*w*(cos(f)>0.?(1./cos(a)-1.)*.7:-.17*up); p=rx(q,a)+aPv; n=rx(n,a); } // leg: a planted foot stays level, a returning foot is lifted
#ifdef BODY
  else if(k==11){ vec4 g=aPv.x<0.?uLgL:uLgR; float x=aPv.x,y0=p.y; vec3 A=vec3(x,.1,.005),K=vec3(x,.5,0.),H=vec3(x,.93,0.); float wa=smoothstep(.17,.1,y0)*g.z,wk=smoothstep(.57,.43,y0)*g.y,wh=smoothstep(1.04,.84,y0)*g.x; p=rx(p-A,wa)+A; n=rx(n,wa); p=rx(p-K,wk)+K; n=rx(n,wk); p=rx(p-H,wh)+H; n=rx(n,wh); p.x+=g.w*smoothstep(.95,.1,y0); } // your legs: ankle, knee, hip
  else if(k==12){ float w=smoothstep(1.46,1.32,p.y),e=smoothstep(1.17,1.06,p.y)*uArm.y; vec3 E=vec3(-.315,1.13,.02); p=rx(p-E,e)+E; n=rx(n,e); p=rx(p-aPv,uArm.x*w)+aPv; n=rx(n,uArm.x*w); p=rz(p-aPv,-uArm.z*w)+aPv; n=rz(n,-uArm.z*w); }
#endif
#ifdef ANIMAL
  else if(k==10){ float g=max(-iB.y,0.),tt=uTime*.37+iB.z*40.; float yw=(sin(tt)*.6+sin(tt*2.3+1.)*.3)*mix(.55,.3,g)*aAn.z,pt=(g*(1.+.07*sin(uTime*2.6+iB.z*9.))+(1.-g)*.10*sin(tt*1.7))*aAn.z; p=rx(p-aPv,pt); n=rx(n,pt); p=ry(p,yw)+aPv; n=ry(n,yw); } // neck: looks about, or lowers to graze when iB.y is below 0
#endif
   else if(k==8){ float a=(sin(iC.z*aAn.y)*iB.y+.16*(1.-iB.y))*aAn.z*sign(aPv.z+p.x); p=rz(p-aPv,a)+aPv; n=rz(n,a); } else if(k==9){ float a=sin(t)*aAn.z*on; p=ry(p-aPv,a)+aPv; n=ry(n,a); }
  vO=p; vON=n; p*=iB.x; 
#ifdef ANIMAL
  p=rx(p,iC.x); n=rx(n,iC.x); p=rz(p,iC.y); n=rz(n,iC.y); p=ry(p,iA.w); n=ry(n,iA.w);
#else
  p=ry(p,iA.w); n=ry(n,iA.w); if(iC.x!=0.||iC.y!=0.){ vec3 U=vec3(iC.x,sqrt(max(1.-iC.x*iC.x-iC.y*iC.y,.05)),iC.y); vec3 T=normalize(vec3(U.y,-U.x,0.)),B=cross(T,U); p=T*p.x+U*p.y+B*p.z; n=T*n.x+U*n.y+B*n.z; }
#endif
  W=(modelMatrix*vec4(p+iA.xyz,1.)).xyz; Nn=normalize(mat3(modelMatrix)*n); }`;
export const objVert = /* glsl */`precision highp float; ${OBJV}
varying vec3 vD; void main(){ place(vP,vN); vD=aPv; vC=aCol; vM=aMat; vF=aFx; vI=iB; 
#ifdef OUTLINE
  vec4 c=viewMatrix*vec4(vP,1.); vP+=vN*.0017*max(-c.z,1.);
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const depthVert = /* glsl */`precision highp float; ${OBJV} void main(){ vec3 a,b; place(a,b); gl_Position=projectionMatrix*viewMatrix*vec4(a,1.); }`;
// patterns: 1 painted plate, 2 ribbed, 3 rubber/fabric, 4 crystal, 5 rock, 6 soil, 7 screen, 8 bare metal, 9 fur/skin, 10 floor grid, 11 solar cells, 12 leaf/organic
export const objFrag = /* glsl */`
precision highp float; ${COMMON}${LIGHT}${LIFE} uniform sampler2D tRock,tReg,tRkd,tSign; varying vec3 vP,vN,vO,vON,vD; varying vec4 vC,vM,vF,vI; uniform float uRoomL;
vec4 tri(sampler2D t,vec3 p,vec3 w){ return texture(t,p.zy)*w.x+texture(t,p.xz)*w.y+texture(t,p.xy)*w.z; }
void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; float d=distance(vP,uCam); vec3 alb=vC.rgb*vC.rgb; float ao=vC.a,ro=vM.x,me=vM.y,em=vM.z; int pt=int(vM.w*255.+.5); float ind=max(vF.x,vI.w),edge=vF.y,sd=vI.z,sss=0.;
  vec3 w=abs(vON); w*=w; w*=w; w/=w.x+w.y+w.z; vec3 q=vO+sd*17.; float nk=smoothstep(40.,6.,d); vec3 wN=abs(N); wN*=wN; wN*=wN; wN/=wN.x+wN.y+wN.z; vec3 emi=vec3(0.);
  if(pt==13){ float h=(vO.x+vO.z-vO.y)*3.4,fw=fwidth(h),s=smoothstep(.25-fw,.25+fw,abs(fract(h)-.5)); alb=mix(alb,vec3(.013),mix(s,.5,smoothstep(.25,.6,fw))); pt=1; } // warning stripes
  bool pr=pt==14; if(pr){ float k=smoothstep(.25,.7,texture(tSign,vD.xy).r); alb=mix(alb,dot(alb,vec3(.33))<.09?vec3(.50,.49,.44):vec3(.016,.017,.019),k*.93); pt=2; }
  if(pt==4||pt==5){ q=vO*vI.x+sd*31.; }
  if(pt==4){ vec4 a=tri(tNoise,q*.9,w),r=tri(tRock,q*1.4,w); alb*=.6+.8*a.r; alb=mix(alb,alb*.35,r.g*.5); ro=mix(ro,ro+.3,a.g*.6); vec3 V=normalize(uCam-vP); float fr=pow(1.-max(dot(N,V),0.),2.5); emi+=alb*fr*.16*(uAmbU+uLC*.1); alb=sat(alb,.78); alb*=.75+.5*smoothstep(.0,.5,vO.y*vI.x); N=normalize(N+(a.bar-.5)*.35*(1.-me));
    if(vF.y>.5&&vF.y<2.){ vec4 k=tri(tRkd,q*1.7,w),v1=tri(tRock,q*2.3+.4,w); if(vF.y>.9&&vF.y<1.2){ float ve=smoothstep(.35,.75,v1.g)*smoothstep(.35,.6,a.r+.1); alb*=.45+.9*k.r; alb=mix(alb,sat(alb,1.5)*3.2+.03,ve*.8); me=mix(me,.8,ve); ro=mix(.85,.28,ve); N=normalize(N+(k.bab-.5)*1.3); } else { alb*=.72+.5*k.r; ro=clamp(ro+.22*k.g*(1.-me),.05,1.); }
      if(uStudio<.5){ // lies in the ground it came from: the rock takes the soil's own colour, dust gathers low and on top, frost and moss follow. Only the shape and a dull sheen give it away
        vec4 rg=texture(tReg,wuv(vP.xz)); vec4 gn=texture(tNoise,vP.xz/23.),gm=texture(tNoise,vP.xz/2.1); vec3 gd=mix(${C('#8a5238')},${C('#b98458')},gn.r*.6+gm.r*.4); gd=mix(gd,${C('#c9a077')},smoothstep(.5,.8,rg.b)*.6); gd=mix(gd,${C('#38302d')},rg.g*.92); gd=mix(gd,${C('#c3d5dd')},smoothstep(.35,.7,rg.r)); gd=mix(gd,${C('#40372e')},uCave); gd=sat(gd,.60)*(.92+.42*k.r);
        float host=step(.9,vF.y),low=smoothstep(.20,.02,vO.y+(gm.r-.5)*.14),top=smoothstep(.35,.85,N.y+(gm.g-.5)*.6); float mixK=mix(.52,.80,host); mixK=max(mixK,max(low*.94,top*mix(.38,.88,host))); alb=mix(alb*.86,gd*.80,mixK); me*=1.-mixK*.9; ro=mix(ro,.92,mixK);
        vec4 lf=texture(tLife,wuv(vP.xz)); float mo=cover(clamp(lf.r*(.35+.65*N.y),0.,1.),clamp(gm.r*.6+gn.g*.4+.05,0.,1.),.12)*mix(.45,.85,host)*(1.-uCave); alb=mix(alb,sat(mix(${C('#47585a')},${C('#7d7480')},gm.g),.8)*(.75+.5*k.r),mo); me*=1.-mo; ro=mix(ro,.95,mo); emi*=.25; }
      if(uStudio<.5){ float tw=pow(max(sin(uTime*(.7+sd*.6)+sd*50.),0.),14.)*smoothstep(7.,22.,d)*smoothstep(70.,25.,d)*smoothstep(.10,.28,vO.y)*max(N.y,0.); emi+=(alb*1.4+.03)*tw*(uAmbU*.9+uLC*.22+.05); } } }
  else if(pt==5){ vec3 pq=vP; vec4 a=tri(tNoise,q*.055,wN),b=tri(tNoise,q*.31,wN),r=tri(tRock,q*.21,wN); vec4 rg=texture(tReg,wuv(pq.xz)); vec3 c=vC.rgb*vC.rgb; float ly=texture(tNoise,vec2(q.y*.05+a.r*.22,.4)).r; c*=.62+.5*ly+.35*(b.r-.4); c=mix(c,${C('#2c2526')}*(.8+.7*b.r),rg.g*.8); c=mix(c,mix(${C('#7fa9bd')},${C('#e3edf0')},b.r),rg.r*.6); c*=1.-.35*r.g; float du=smoothstep(.35,.85,N.y+(b.r-.5)*.5); c=mix(c,mix(${C('#b1714a')},${C('#dfe9ec')},rg.r)*(.8+.3*b.r),du*.26*(1.-rg.g*.7)*(1.-uWetR)); if(rg.r>.3){ float hb=vO.y*vI.x+(b.r-.5)*1.1+(a.g-.5)*.8; c=mix(c,${C('#dbe4e8')}*(.85+.2*b.g),smoothstep(.95,.25,hb)*rg.r); } vec4 L=texture(tLife,wuv(pq.xz)); float mo=cover(clamp(L.r*1.1*(.45+.55*N.y),0.,1.),clamp(b.r*.55+a.g*.25+.15+N.y*.12,0.,1.),.12); c=mix(c,mix(${C('#3c4e50')},${C('#7d6c7c')},b.g)*(.7+.6*b.r),mo*.92); c*=1.-.45*uWetR*(1.-mo*.6); alb=sat(c,.60)*.74; ro=mix(.92,.45,uWetR); float g=smoothstep(0.,.5,vO.y*vI.x+.2); ao*=mix(.55,1.,g); vec3 nd=(b.bab-.5)*.9+(r.bab-.5)*.8*smoothstep(60.,8.,d); 
#ifdef HQ
    if(d<55.){ float dk=smoothstep(55.,10.,d),dn=smoothstep(12.,3.,d); vec4 e=tri(tRkd,q*.52,wN),f=tri(tRkd,q*1.9+.3,wN); nd+=((e.bab-.5)*2.5+(f.bab-.5)*1.5*dn)*dk; float hd=e.r*.72+f.r*.28; float du2=smoothstep(.50,.85,N.y+(hd-.5)*-.9)*(1.-mo); alb*=mix(.85,(.14+1.22*hd)*(.70+.44*e.g),dk); alb=mix(alb,mix(${C('#a06a48')},${C('#e3ecef')},rg.r)*(.6+.6*f.r),du2*.34*dk*(1.-rg.g*.7)); alb*=mix(1.,1.-.55*smoothstep(.35,.12,hd),dk); ao*=mix(1.,.55+.55*hd,dk); }
#endif
    nd-=N*dot(nd,N); N=normalize(N+nd); if(uWater>-900.){ float wl=smoothstep(.7,.1,vP.y-uWater); alb*=1.-.5*wl; } }
  else if(pt==9){ vec4 a=tri(tNoise,q*vec3(2.2,.7,2.2),w),b=tri(tNoise,q*.6,w); vec4 h=tri(tRkd,q*1.15,w),f=tri(tNoise,q*vec3(9.,2.4,9.),w); alb=sat(alb,.70); alb*=(.50+.55*b.r+.28*a.r)*(.80+.40*f.r);
    float leg=smoothstep(.95,.15,vO.y),bel=smoothstep(-.2,-.9,vON.y); alb=mix(alb,alb*vec3(1.22,1.18,1.10),bel*.5); alb=mix(alb,${C('#5a4634')}*(.6+.5*a.r),leg*.45*(1.-uStudio*.7)); alb*=mix(1.,.62+.62*h.r,nk*.85);
    vec3 nd=(h.bab-.5)*1.15*nk+(f.bab-.5)*.55*smoothstep(14.,3.,d)+(b.bab-.5)*.35; nd-=N*dot(nd,N); N=normalize(N+nd); ao*=mix(1.,.65+.5*h.r,nk); ro=.72+.2*b.g; sss=.06; }
  else if(pt==12){ vec4 a=tri(tNoise,q*1.6,w); alb=sat(alb,.74); alb*=.55+.75*a.r; sss=.5; }
  else if(pt==6){ vec4 a=tri(tRock,q*1.2,w); alb*=.6+.6*a.r; N=normalize(N+(a.bab-.5)); }
  else if(pt==7){ float sx=dot(q,vec3(1.,0.,1.)),rw=floor(q.y*60.); vec2 u=fract(vec2(sx*120.,q.y*60.)); float ln=step(fract(sx*4.),.25+.6*h21(vec2(rw,floor(sx*4.)+floor(uTime*.4+h21(vec2(rw))*5.)))); float li=mix(.13,smoothstep(.2,.35,u.y)*step(h21(vec2(floor(sx*120.),rw)),.8)*ln,smoothstep(14.,3.,d)); emi+=alb*(.035+.62*li)*(.35+.65*vI.y)*(.93+.07*sin(uTime*30.)); alb*=.05; }
  else if(pt==11){ vec3 g=abs(fract(vO*vec3(5.,5.,5.))-.5); float l=smoothstep(.46,.49,max(g.x*step(w.x,.5),g.z*step(w.z,.5))); alb=mix(${C('#101c3c')},${C('#8b98a8')},l*.55); vec2 id=floor(vO.xz*5.); alb*=.8+.4*h21(id); ro=.16; me=.35; float du=tri(tNoise,q*.4,w).r; alb=mix(alb,${C('#a8673f')},smoothstep(.45,1.,du)*.10*(1.-uWetR)); alb=sat(alb,.8); }
  else { vec4 a=tri(tNoise,q*.55,w),b=tri(tNoise,q*2.7,w); 
    if(pt==1){ // painted plate: seams, rivets, chipped edges, dust from the ground up
      vec2 uv=w.x>.5?vO.zy:w.y>.5?vO.xz:vO.xy; vec4 hi=texture(tNoise,(uv+sd*17.)*6.3); float px=d*.0011; /* fine layers need only the side the plate faces: one read, not three */ vec2 pc=uv*vec2(1.05,.92)+vec2(.31,.27),pf=.5-abs(fract(pc)-.5); vec2 ds=pf/vec2(1.05,.92); float dm=min(ds.x,ds.y);
      float gr=(1.-smoothstep(.0025,.0055+px,dm))*nk,ou=1.-ind*.7; vec2 al=(fract(uv*8.)-.5)/8.; float dr=min(length(vec2(ds.x-.032,al.y)),length(vec2(ds.y-.032,al.x))),rn=smoothstep(24.,8.,d),rv=(1.-smoothstep(.0055,.0085+px,dr))*rn; // plate joints, with a row of rivets each side
      float wr=b.r*.5+hi.r*.45+a.r*.2+mix(-.055,.25,min(edge,1.))*ou-ind*.16,pm=smoothstep(.876,.893,wr)*smoothstep(60.,18.,d),ch=smoothstep(.90,.92,wr)*smoothstep(60.,18.,d); // paint gone to primer, then to steel
      vec2 su=vec2(vO.x+vO.z,vO.y); float sa=texture(tNoise,vec2(su.x*2.9+sd,su.y*.11)).r,sb=texture(tNoise,vec2(su.x*7.3-sd,su.y*.23)).r,str=smoothstep(.58,.86,sa*.6+sb*.4)*(1.-w.y)*ou*smoothstep(.45,.75,a.g),sp=smoothstep(.70,.78,hi.g*.5+b.g*.5)*ou;
      alb=sat(alb,.86); alb*=.92+.12*h21(floor(pc)+floor(vO.y*.3)); alb*=.90+.20*a.r; alb=mix(alb,vec3(dot(alb,vec3(.3,.6,.1)))*1.18,smoothstep(.2,.95,vON.y)*.22*ou); alb*=1.-.20*str; alb*=1.-.22*sp; alb*=mix(.58,1.,smoothstep(.25,.92,ao));
      alb=mix(alb,vec3(.085,.052,.042),pm*.85*(1.-em)); alb=mix(alb,mix(vec3(.10,.095,.09),vec3(.26,.25,.24),hi.r),ch*.9); me=mix(me,.8,ch*.85); alb*=1.-.72*gr*(1.-em); alb*=1.+.18*rv;
      ro=clamp(.36+.30*b.r+.12*(hi.r-.5)+.22*str+.10*a.g,.2,1.); ro=mix(ro,.42,ch); 
      float ht=(hi.r*.0011+(rn>0.?texture(tNoise,uv*19.).r*.00035*rn:0.)-(pm+ch)*.0006-gr*.0035+rv*.0035)*nk; if(nk>0.){ vec3 dx=dFdx(vP),dy=dFdy(vP),r1=cross(dy,N),r2=cross(N,dx); float dt=dot(dx,r1); vec3 gN=sign(dt)*(dFdx(ht)*r1+dFdy(ht)*r2); N=normalize(abs(dt)*N-clamp(gN,-abs(dt)*.8,abs(dt)*.8)); } }
    else if(pr){ alb*=.82+.3*a.r; ro=clamp(ro+(b.r-.5)*.3,.2,1.); }
    else if(pt==2){ float r=sin(vO.y*60.); alb*=.8+.2*r*nk; N=normalize(N+vec3(0,cos(vO.y*60.)*.35*nk*(1.-w.y),0)); alb*=.8+.35*a.r; }
    else if(pt==3){ vec2 u=vO.xy*160.; alb*=.8+.4*a.r; alb*=1.-.12*(sin(vO.y*400.)*sin((vO.x+vO.z)*400.))*smoothstep(6.,1.,d); }
    else if(pt==8){ alb*=.7+.45*b.r; ro=clamp(ro+(a.g-.5)*.4,.1,1.); alb=mix(alb,${C('#5f3a26')},smoothstep(.62,.9,a.g*.6+b.g*.4)*.65); ro=mix(ro,.9,smoothstep(.62,.9,a.g*.6+b.g*.4)*.6); }
    else if(pt==10){ vec2 g=abs(fract(vO.xz)-.5); float l=smoothstep(.47,.495,max(g.x,g.y)); vec2 t=fract(vO.xz*9.)-.5; float dot1=smoothstep(.2,.12,length(t*vec2(1.,2.3)))*smoothstep(9.,2.,d); alb*=1.-.55*l; alb*=1.+.25*dot1; ro=mix(.55,.4,dot1); alb*=.75+.4*a.r; alb=mix(alb,${C('#8d5535')},smoothstep(.5,.95,a.r)*.28); }
    if(vF.z>.01){ float dn=texture(tNoise,((w.x>.5?vO.zy:w.y>.5?vO.xz:vO.xy)+sd*17.)*4.1).r,gy=vF.z*smoothstep(1.1,.0,vO.y+(a.r-.5)*.7+(dn-.5)*.9)+vF.z*.8*smoothstep(.55,.95,vON.y)*smoothstep(.42,.62,a.r*.5+dn*.5); vec3 du=${C('#a4633f')}; alb=mix(alb,du*(.7+.5*b.r),clamp(gy*.75,0.,.8)*(1.-uWetR*.6)*(1.-em)*(1.-uStudio*.8)); ro=mix(ro,.95,gy*.6); }
    if(vF.z>.84&&uStudio<.5&&pt==1){ vec4 st=texture(tNoise,vec2((vO.x+vO.z)*.23,vO.y*.035)),bg=tri(tNoise,vO*.085,w); float ru=smoothstep(.42,.85,st.r*.55+bg.r*.55); alb=mix(alb,mix(${C('#5a3322')},${C('#8a4f31')},b.r),ru*.62); float bu=smoothstep(.70,.92,bg.g*.6+a.r*.4); alb=mix(alb,${C('#1d1a19')},bu*.8); ro=mix(ro,.95,max(ru,bu)); alb*=.86; }
    if(uStudio<.5&&pt==1&&vF.z>.01) ro=mix(ro,ro*.6,uWetR); }
  if(em>0.&&pt!=7){ float fc=max(dot(N,normalize(uCam-vP)),0.); float bl=(.38+.8*fc*fc)*(.62+.76*tri(tNoise,q*1.7,w).r); if(vF.w>.01) bl*=smoothstep(.55,.7,fract(uTime*vF.w*2.5+sd)); emi+=vC.rgb*vC.rgb*em*3.6*bl*mix(.06,1.,vI.y); }
  vec3 c=lit(vP,N,alb,ro,me,ao,ind,sss); if(ind>.01){ float up=N.y*.5+.5; c+=(alb*(1.-me*.6)+pow(1.-ro,3.)*.12)*uRoomL*mix(vec3(.30,.29,.27),vec3(.62,.57,.50),up)*ao*mix(1.,vI.y>.5?1.:.12,step(vI.w,.5)*vF.x)*ind; }
  c+=emi;
#ifdef OUTLINE
  gl_FragColor=vec4(vec3(.50,.47,.41)*mix(1.,.45,uNight),1.);   // a thin dusty rim, no neon
#elif defined(GHOST)
  { vec3 V=normalize(uCam-vP); float fr=pow(1.-abs(dot(N,V)),1.6); float sl=.6+.4*sin(vP.y*70.-uTime*6.); vec3 gc=vI.y>.5?vec3(.30,.95,.80):vec3(1.,.28,.18); gl_FragColor=vec4(gc*(.16+fr*.9+.10*dot(N,vec3(.3,.8,.4)))*sl,1.); }
#else
  gl_FragColor=vec4(uStudio>.5?tone(c):tone(fogIt(c,vP)),1.);
#endif
}`;
export const glassFrag = /* glsl */`
precision highp float; ${COMMON}${LIGHT} varying vec3 vP,vN,vO,vON; varying vec4 vC,vM,vF,vI;
void main(){ vec3 N=normalize(vN); if(!gl_FrontFacing) N=-N; vec3 V=normalize(uCam-vP); float nv=max(dot(N,V),0.); float F=.04+.8*pow(1.-nv,4.); vec3 R=reflect(-V,N); vec3 r=skyBase(vec3(R.x,abs(R.y),R.z)); float in1=max(vI.w,vF.x); vec3 H=normalize(V+uL); float sp=pow(max(dot(N,H),0.),300.)*4.*(1.-in1); float du=smoothstep(.5,.95,texture(tNoise,vO.xy*.4+vO.z*.3).r)*.10; vec3 t=vC.rgb*vC.rgb; float a=vM.x; vec3 c=t*(uAmbU*.6+uLC*.12)*a+r*F*(1.-in1*.8)+uLC*sp+vec3(.5,.35,.22)*du*uAmbU+t*vM.z*3.*vI.y; float al=clamp(a+F*.8+du,0.,1.);
#ifdef GHOST
  gl_FragColor=vec4(vec3(.2,.7,.6)*.25,1.);
#else
  gl_FragColor=vec4(tone((uStudio>.5?c:fogIt(c/max(al,.05),vP)*al)/max(al,.05))*al,al);
#endif
}`;
/* ---------------------------------------------------------------- grass, flowers, pebbles: placed on the GPU on a grid that follows the player */
export const scatVert = /* glsl */`precision highp float; ${HEIGHT} ${COMMON.replace('#define PI', '#define PI')} uniform sampler2D tLife,tReg,tNor; uniform sampler2D tMask; uniform vec3 uMask; uniform vec4 uS; attribute vec2 iG; attribute vec4 aCol; varying vec3 vP,vN; varying vec4 vC; varying vec2 vU; varying float vR; uniform float uWind;
void main(){ vec2 cell=(modelMatrix[3].xz)+iG*uS.x; vec2 id=floor(cell/uS.x+.5); vec2 r=h22(id),r2=h22(id+91.7); vec2 w=cell+(r-.5)*uS.x*1.1; float dc=distance(w,uCam.xz); vec2 uv=w/4096.+.5; vec4 L=texture(tLife,uv); vec2 nr=textureLod(tNor,uv,1.).rg*2.-1.; float sl=1.-sqrt(max(1.-dot(nr,nr),0.)); 
#if KIND<2
  if(L.g<.02||dc>uS.y){ gl_Position=vec4(2.,2.,2.,1.); return; }
#endif
  vec4 n9=texture(tNoise,vec2(w.x*.8+w.y*.6,w.y*.8-w.x*.6)/173.),n1=texture(tNoise,w/23.); float s=0.; float edge=1.-smoothstep(uS.y*.72,uS.y,dc);
#if KIND==0
  float g=L.g*smoothstep(.34,.14,sl); float nn=clamp(n1.r*.45+n9.r*.25+r2.x*.3,0.,1.); s=smoothstep(1.-g-.12,1.-g+.18,nn)*step(.02,g); s*=.55+.75*r2.y+.45*n9.g; s*=mix(1.,.7,L.b);
#elif KIND==1
  float g=L.g*smoothstep(.3,.12,sl); float pk=smoothstep(.55,.75,texture(tNoise,w/67.).g); s=step(1.-g*.30*pk*pk-.02*g,r2.x)*step(.25,g)*(.42+.42*r2.y);
#else
  vec4 rg=texture(tReg,uv); vR=rg.r; vec4 nc=texture(tNoise,vec2(w.x*.6-w.y*.8,w.x*.8+w.y*.6)/39.); float cw=smoothstep(.52,.86,nc.r*.62+n1.r*.38),big=r2.y*r2.y; big*=big; s=step(mix(.66+rg.b*.26-smoothstep(.55,.8,n1.g)*.25-sl*.4-cw*.5+smoothstep(.60,.70,rg.b)*.60,1.02-cw*.72-smoothstep(.75,.95,nc.g)*.14,rg.r),r2.x)*(.22+r2.y*.28+big*r2.y*2.1*(.35+.9*cw))*(1.-L.g*.7);
#endif
  float y=hAt(w); if(uWater>-900.&&y<uWater+.12) s*=KIND==2?1.:0.; s*=edge; { vec2 mu=(w-uMask.xy)/256.; if(uMask.z>.5&&max(abs(mu.x-.5),abs(mu.y-.5))<.5&&textureLod(tMask,mu,0.).r>.5) s=0.; } 
#if KIND==2
  float ic=smoothstep(.35,.65,vR);
#endif
  vR=r2.x; vC=aCol; vec3 p=position,n=normal; float a=r.x*6.283,ca=cos(a),sa=sin(a); if(s<.02){ gl_Position=vec4(2.,2.,2.,1.); return; }
  p.xz=mat2(ca,sa,-sa,ca)*p.xz; n.xz=mat2(ca,sa,-sa,ca)*n.xz; vec3 Ng=normalize(vec3(nr.x,1.-sl,nr.y));
#if KIND==2
  // every stone gets its own proportions. On ice it sits half sunk, and its foot spreads into a snow collar with a tail downwind
  p*=s*uS.z; p.x*=.7+.75*r2.x; p.y*=.5+.75*r.y+.35*ic*r.x; float ft=ic*smoothstep(.45,.12,aCol.r); vC.g=ic; p.y-=s*uS.z*mix(.02,.028+.034*r.y,ic); { vec2 lw=vec2(.86,.51); float dn=max(dot(normalize(p.xz+1e-4),lw),0.); p.xz*=1.+ft*(.5+.5*r2.x); p.xz+=lw*dn*dn*ft*s*uS.z*.22; n=normalize(mix(n,Ng,ft*.8)); } vC.b=p.y/(s*uS.z*.1);
#else
  float hh=p.y; p*=s*uS.z; p.xz*=uS.w; float gu=texture(tNoise,w/37.+uTime*vec2(.05,.02)).r; float k=hh*hh; vec2 wd=vec2(.86,.4)*(gu-.32)*.75*uWind+vec2(sin(uTime*2.3+r.x*20.),cos(uTime*1.9+r.y*20.))*.05*uWind; vec2 aw=w-uCam.xz; float pd=length(aw); wd+=aw/max(pd,.1)*smoothstep(.9,.1,pd)*.8; p.xz+=wd*k*s*uS.z; p.y-=dot(wd,wd)*k*.35*s*uS.z; n=normalize(mix(n,Ng,.72));
#endif
  vN=n; vU=uv; p.y-=sl*.05; vP=vec3(w.x,y,w.y)+p; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const scatFrag = /* glsl */`precision highp float; ${COMMON}${LIGHT} uniform sampler2D tReg,tRkd; varying vec3 vP,vN; varying vec4 vC; varying vec2 vU; varying float vR;
void main(){ vec3 N=normalize(vN); vec3 a;
#if KIND==0
  float n=texture(tNoise,vP.xz/61.).r,m=texture(tNoise,vP.xz/13.).g; vec3 b=mix(${C('#46605f')},${C('#84908c')},vR*.6+m*.3); b=mix(b,mix(${C('#6b465c')},${C('#a07a86')},vR),smoothstep(.46,.70,n+(vR-.5)*.12)*.9); b=mix(b,${C('#b0906c')},max(smoothstep(.60,.95,m)*.45,step(.84,fract(vR*13.7))*.75)*(.35+.65*vC.r)); b=mix(b,${C('#3d5359')},texture(tLife,vU).b*.35); a=b*mix(.12,.74,vC.r)*(.8+.4*m); vec3 c=lit(vP,N,a,.75,0.,mix(.22,1.,vC.r),0.,.5);
#elif KIND==1
  vec3 f=vR<.35?${C('#c98f62')}:fract(vR*7.)<.45?${C('#d8c7ae')}:${C('#8d7596')}; a=mix(${C('#4a5b5a')},f*(.55+.6*vC.r),vC.g); a=mix(a,${C('#e4c79a')},vC.b); a=sat(a,.78); vec3 c=lit(vP,N,a*(.5+.4*vC.r),.6,0.,.9,0.,.6);
#else
  vec4 rg=texture(tReg,vU); vec4 n=texture(tNoise,vP.xz*1.3+vP.y); a=mix(${C('#6b4636')},${C('#a07a60')},vR);
#ifdef HQ
  float sk=smoothstep(30.,6.,distance(vP,uCam)); vec3 sw3=abs(N); vec2 sq=sw3.y>.62?vP.xz:sw3.x>sw3.z?vP.zy:vP.xy; vec4 kr=texture(tRkd,sq/.85+vR*7.); a*=mix(.9,.18+1.30*kr.r,sk)*(.62+.5*fract(vR*17.3)); N=normalize(mix(N,normalize(cross(dFdx(vP),dFdy(vP))),.5)); N=normalize(N-(sw3.y>.62?vec3(kr.b-.5,0.,kr.a-.5):sw3.x>sw3.z?vec3(0.,kr.a-.5,kr.b-.5):vec3(kr.b-.5,kr.a-.5,0.))*1.5*sk);
#endif
 a=mix(a,${C('#2f2829')},rg.g*.9); a=mix(a,mix(${C('#8fb3c2')},${C('#e8f0f2')},vR),rg.r*.7); a*=.6+.7*n.r; a=mix(a,${C('#55666a')},texture(tLife,vU).r*.7*smoothstep(.2,.9,N.y)); a=sat(a,.72); a*=1.-.45*uWetR; if(vC.g>.01){ a=mix(a,mix(${C('#4a4d52')},${C('#8a8a88')},vR)*(.55+.8*n.r),vC.g*.85); float sw=max(smoothstep(.75,.25,vC.b+(n.g-.5)*.7),smoothstep(.55,.9,N.y+(n.r-.5)*.7)*.85)*vC.g; a=mix(a,${C('#dbe4e8')}*(.86+.14*n.r),sw); n=mix(n,vec4(.5),sw*.8); } vec3 c=lit(vP,normalize(N+(n.bab-.5)*.8),a,.9,0.,.55+.45*vC.r,0.,0.);
#endif
  gl_FragColor=vec4(tone(fogIt(c,vP)),1.); }`;
/* ---------------------------------------------------------------- trees and bushes (leaf cards + bark), instanced from the CPU */
export const treeVert = /* glsl */`precision highp float; ${COMMON} attribute vec4 aCol,aUv; attribute vec4 iA,iB; varying vec3 vP,vN; varying vec4 vC; varying vec2 vU; varying float vK,vS; uniform float uWind;
void main(){ vec3 p=position,n=normal; float c=cos(iA.w),s=sin(iA.w); p*=iB.x*vec3(iB.w,1.,iB.w); p.xz=mat2(c,-s,s,c)*p.xz; n.xz=mat2(c,-s,s,c)*n.xz; float k=aUv.w; float g=texture(tNoise,iA.xz/90.+uTime*vec2(.03,.012)).r-.3; p.xz+=vec2(.8,.35)*g*k*k*.5*iB.x*uWind; p+=vec3(sin(uTime*2.1+p.y*3.+iB.z*50.),sin(uTime*2.7+p.x*4.),cos(uTime*1.8+p.z*3.))*.035*k*min(aUv.z,1.)*uWind;
  vP=p+iA.xyz; vN=n; vC=aCol; vU=aUv.xy; vK=aUv.z; vS=iB.z; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
export const treeFrag = /* glsl */`precision highp float; ${COMMON}${LIGHT} uniform sampler2D tLeaf; varying vec3 vP,vN; varying vec4 vC; varying vec2 vU; varying float vK,vS;
void main(){ vec3 N=normalize(vN); vec3 a=vC.rgb*vC.rgb; float ro=.9,ss=0.; float ao=vC.a;
  a*=mix(vec3(1.16,.93,.94),vec3(.86,1.02,1.12),vS);
  if(vK>1.5){ // living membrane: ribs, mottling, a damp sheen, and light through it from behind
    vec4 m=texture(tNoise,vU*vec2(.16,.55)+vS*3.),m2=texture(tNoise,vU*vec2(.9,2.3)); float cl2=smoothstep(45.,8.,distance(vP,uCam)),rb=smoothstep(.17,.03,abs(fract(vU.x)-.5))*cl2; if(!gl_FrontFacing) N=-N; vec3 V=normalize(uCam-vP); if(dot(N,V)<0.) N=-N; a=sat(a,.80)*(.42+.80*m.r+.30*(m2.r-.5)); a=mix(a,a*vec3(1.9,1.65,1.45),smoothstep(.62,.80,m2.g*.5+m.g*.5)*.55*cl2); a*=1.-.42*rb; N=normalize(N+vec3(m2.b-.5,(m.b-.5)*.6,m2.a-.5)*.75*cl2);
    float bk=max(-dot(V,uL),0.); a*=1.+bk*vec3(1.7,1.0,.75)*ao; vec3 c=lit(vP,N,a,.46+.22*m2.r,0.,ao,0.,.34); gl_FragColor=vec4(tone(fogIt(c,vP)),1.); return; }
  if(vK>.5){ vec4 t=texture(tLeaf,vU); float al=t.a; 
#ifdef A2C
    al=(al-.45)/max(fwidth(al),.001)+.5; if(al<.05) discard;
#else
    if(al<.45) discard; al=1.;
#endif
    a=mix(a,a*vec3(1.22,.98,.86),t.g*.45); a*=(.10+t.r*t.r*1.15)*mix(.56,1.,smoothstep(.2,.85,ao)); a=mix(a,t.r*vec3(.60,.50,.47)*(.4+.6*ao),smoothstep(.35,.65,t.b)); a=sat(a,.72); ro=.82; ss=.5;
    float g1=t.g*6.283,cl1=smoothstep(60.,8.,distance(vP,uCam)); N=normalize(N+vec3(cos(g1),.15,sin(g1))*.5*cl1); vec3 V=normalize(uCam-vP); float bk=max(-dot(V,uL),0.); a*=1.+bk*bk*ao*vec3(1.05,.62,.50)*(.4+.6*t.r);
    vec3 c=lit(vP,N,a,ro,0.,ao,0.,ss); gl_FragColor=vec4(tone(fogIt(c,vP)),clamp(al,0.,1.)); return; }
  vec4 b=texture(tNoise,vec2(vU.x*.9,vU.y*.16)); { vec4 b2=texture(tNoise,vec2(vU.x*3.1,vU.y*.7)); a=sat(a,.68)*(.34+.75*b.g+.40*b2.r); N=normalize(N+vec3(b.b-.5+(b2.b-.5)*.8,(b2.a-.5)*.5,b.a-.5)*1.7); } vec3 c=lit(vP,N,a,ro,0.,ao,0.,0.); gl_FragColor=vec4(tone(fogIt(c,vP)),1.); }`;
export const treeDepthFrag = /* glsl */`precision highp float; uniform sampler2D tLeaf; varying vec2 vU; varying float vK; void main(){ if(vK>.5&&vK<1.5&&texture(tLeaf,vU).a<.45) discard; gl_FragColor=vec4(1.); }`;
/* ---------------------------------------------------------------- particles and rain */
export const partVert = /* glsl */`precision highp float; ${COMMON} attribute vec4 iP,iV,iK; attribute vec4 iQ; varying vec2 vU; varying vec4 vC; varying vec3 vP; varying float vT,vS;
void main(){ float t=uTime-iP.w,l=iV.w; if(t<0.||t>l){ gl_Position=vec4(2.,2.,2.,1.); return; } float k=t/l; vec3 p=iP.xyz+iV.xyz*(1.-exp(-t*iQ.y))/iQ.y+vec3(0,iQ.x*t*t*.5,0); float s=iQ.z*(1.+iQ.w*k); vec4 v=viewMatrix*vec4(p,1.); float a=iP.x*7.+t*.3; vec2 q=position.xy; vec2 qr=mat2(cos(a),sin(a),-sin(a),cos(a))*q; v.xy+=qr*s; vP=p; vU=q; vS=iP.z; vT=k; vC=iK; gl_Position=projectionMatrix*v; }`;
export const partFrag = /* glsl */`precision highp float; ${COMMON} varying vec2 vU; varying vec4 vC; varying vec3 vP; varying float vT,vS;
void main(){ float r=length(vU)*2.; float add=step(vC.a,0.); float a; vec3 c;
  if(add>.5){ a=pow(max(1.-r,0.),1.7)*(1.-vT)*-vC.a; c=vC.rgb*1.7; gl_FragColor=vec4(tone(c)*a,a*.25); return; }
  float n=texture(tNoise,vU*.22+vS).r; a=smoothstep(1.,.2,r+(n-.5)*.9)*smoothstep(0.,.12,vT)*(1.-vT)*vC.a; c=vC.rgb*(uAmbU+uLC*.32); c=fogIt(c,vP); gl_FragColor=vec4(tone(c)*a,a); }`;
export const rainVert = /* glsl */`precision highp float; ${COMMON} uniform float uRain,uShelter; attribute vec4 iP; varying float vA; varying vec2 vU; uniform vec3 uRV;
void main(){ vec3 b=vec3(26.,18.,26.); vec3 o=iP.xyz*b+uRV*(uTime+iP.w*40.); vec3 p=mod(o-uCam,b)-b*.5+uCam; vec3 v=normalize(uRV); vec3 side=normalize(cross(v,p-uCam)); float len=length(uRV)*.028; p+=v*position.y*len+side*position.x*.015; vec3 q=p-uCam; vA=step(iP.w,uRain)*smoothstep(uShelter-.4,uShelter+.4,length(q.xz))*smoothstep(.4,1.4,length(q)); vU=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const rainFrag = /* glsl */`precision highp float; ${COMMON} varying float vA; varying vec2 vU; uniform vec3 uRC; void main(){ float a=vA*(1.-abs(vU.x)*2.)*smoothstep(.5,.1,abs(vU.y))*.6; if(a<.004) discard; gl_FragColor=vec4(tone(uRC*(uAmbU*1.2+uLC*.15))*a,a); }`;
