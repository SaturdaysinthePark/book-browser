// The four-reader film. window.seek(t) draws the frame at t seconds; everything is a pure function of t.
// Scenes are nested: scene i+1 is the plate printed on the page behind scene i's cover, so one number S
// (-1 = the cream title page, 0..3 = the readers) says where the camera is, forwards and on the way back out.
const W=1080,H=1920,PI=Math.PI,INK='#141414',RUST='#a33a1e',PAPER='#f5f3ee',CREAM='#f1ebda',K='#120a10';
const SERIF='"Instrument Serif"',MONO='"IBM Plex Mono"',CABIN='Cabin';
const SK='#f2a07c',SKd='#cc6a5c';
const CV=document.getElementById('c'),MAIN=CV.getContext('2d');let c=MAIN;
const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x)),lerp=(a,b,t)=>a+(b-a)*t;
const io=(t,a,b)=>{const x=clamp((t-a)/(b-a));return x*x*x*(x*(6*x-15)+10)};                // smootherstep
const out=(t,a,b)=>1-Math.pow(1-clamp((t-a)/(b-a)),3);
const spr=(t,a,d=.7,z=.55)=>{const x=t-a;if(x<=0)return 0;if(x>=d*1.6)return 1;const w=5.2/d,wd=w*Math.sqrt(1-z*z);const v=1-Math.exp(-z*w*x)*(Math.cos(wd*x)+z*w/wd*Math.sin(wd*x));const k=clamp((x-d)/(d*.6));return v*(1-k)+k};
const wob=(t,f,p=0)=>Math.sin(t*f+p)*.6+Math.sin(t*f*1.73+p*2.1)*.4;                          // slow organic drift
const cnv=(w,h)=>{const e=document.createElement('canvas');e.width=w;e.height=h;return e};
const M=()=>new DOMMatrix();const withM=(m,f)=>{c.save();c.transform(m.a,m.b,m.c,m.d,m.e,m.f);f();c.restore()};
const about=(x,y,o)=>{let m=M().translate(x+(o.x||0),y+(o.y||0));if(o.r)m=m.rotate(o.r);if(o.sx||o.sy)m=m.scale(o.sx||1,o.sy||1);return m.translate(-x,-y)};

// ------------------------------------------------------------------ timeline (seconds)
const T={push:[2.5,8.9,15.6,23.3],dur:2.6,rew:[31.6,35.4],grid:35.45,net:39.7,logo:41.7,end:45.4};
const START=T.push.map(p=>p+T.dur-.45);                                                      // when each reader comes alive
const CARD=[[0,8.75],[0,15.4],[0,21.7],[0,31.1]].map((a,i)=>[START[i]+.6,a[1]]);
const BUBBLE=21.95;
function camS(t){let S=-1;for(const p of T.push)S+=.26*io(t,p,p+1.2)+.74*io(t,p+.75,p+T.dur);const x=clamp((t-T.rew[0])/(T.rew[1]-T.rew[0])),e=lerp(x*x*(3-2*x),x*x*x*(x*(6*x-15)+10),.35);return S-4*e}

// ------------------------------------------------------------------ images
const SC=['amory','stephen','danglars','quixote'],IMG={};
async function load(){const idx=await(await fetch('/out/layers/index.json')).json();const jobs=[];
 for(const s of SC){IMG[s]={};for(const l of idx[s])jobs.push((async()=>{const b=await(await fetch('/out/layers/'+s+'-'+l.n+'.png')).blob();IMG[s][l.n]=Object.assign({im:await createImageBitmap(b)},l)})())}await Promise.all(jobs)}
const lay=(s,n)=>{const l=IMG[SC[s]][n];c.drawImage(l.im,l.x,l.y,l.w,l.h)};

// ------------------------------------------------------------------ brush + eyes, drawn live so they blend smoothly
const cub=(p,t)=>{const a=1-t,q=[a*a*a,3*a*a*t,3*a*t*t,t*t*t];return[q[0]*p[0]+q[1]*p[2]+q[2]*p[4]+q[3]*p[6],q[0]*p[1]+q[1]*p[3]+q[2]*p[5]+q[3]*p[7]]};
function brush(p,w,o={}){const n=26,t0=o.t0??.2,t1=o.t1??.15,fat=o.fat??.5,A=[],B=[];const P=[];for(let i=0;i<=n;i++)P.push(cub(p,lerp(o.a??0,o.b??1,i/n)));
 for(let i=0;i<=n;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(n,i+1)],x=b[0]-a[0],y=b[1]-a[1],l=Math.hypot(x,y)||1,t=i/n;const k=t<fat?t0+(1-t0)*Math.sin(t/fat*PI/2):t1+(1-t1)*Math.cos((t-fat)/(1-fat)*PI/2),h=w*k/2;A.push([P[i][0]-y/l*h,P[i][1]+x/l*h]);B.push([P[i][0]+y/l*h,P[i][1]-x/l*h])}
 c.beginPath();A.concat(B.reverse()).forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.closePath();c.fillStyle=o.c||K;c.fill()}
const mixP=(a,b,t)=>a.map((v,i)=>lerp(v,b[i],t));
// e: u upper lid, l lower lid (both left corner → right corner), iris (x,y,r,col), pup radius. shut 0..1, wide 0..1
function eye(e,shut,wide,gx,gy){
 const up=e.u.map((v,i)=>(i===3||i===5)?v-wide*9:v),lid=mixP(up,e.l,shut*.97);
 const lens=(a,b)=>{c.beginPath();c.moveTo(a[0],a[1]);c.bezierCurveTo(a[2],a[3],a[4],a[5],a[6],a[7]);c.bezierCurveTo(b[4],b[5],b[2],b[3],b[0],b[1]);c.closePath()};
 lens(up,e.l);c.fillStyle=e.skin||SK;c.fill();
 c.save();lens(lid,e.l);c.clip();c.fillStyle='#f4eaf6';c.fillRect(e.x-90,e.y-90,180,180);
 const x=e.x+gx,y=e.y+gy,ci=(X,Y,r,f)=>{c.beginPath();c.arc(X,Y,r,0,2*PI);c.fillStyle=f;c.fill()};
 if(e.col)ci(x,y,e.r,e.col);ci(x,y,e.p,K);ci(x+e.p*.4,y-e.p*.45,e.p*.38,'#fff');if(e.r>20)ci(x-8,y+10,3,'#ffb04a');
 // the lid's shadow on the eye
 c.translate(0,7);lens(up.map((v,i)=>i%2?v-60:v),lid);c.fillStyle='rgba(90,40,90,.22)';c.fill();c.restore();
 const ext=lid.slice();ext[0]-=6;ext[1]+=3;ext[6]+=6;ext[7]+=3;brush(ext,e.w||10,{t0:.28,t1:.24});brush(e.l,3.6,{a:.1,b:.94})}
// a blink about every 2–3 s, quick down and softer up
const blink=(t,seed)=>{let v=0;for(let i=0;i<30;i++){const b=.9+i*2.35+((Math.sin(i*12.9+seed*7.3)*43758.5)%1)*.8;const x=t-b;if(x>0&&x<.26)v=Math.max(v,x<.08?io(x,0,.08):1-io(x,.1,.26))}return v};
// eyes travelling along lines of print: slow right, quick back
const scan=t=>{const p=(t/1.25)%1;return p<.8?lerp(-1,1,io(p,0,.8)):lerp(1,-1,io(p,.8,1))};
const EYES=[
 {pre:M().translate(0,46).multiply(about(540,940,{r:-5})),a:[
  {u:[444,694,464,680,498,682,518,700],l:[444,694,464,712,500,712,518,700],x:484,y:700,r:13,p:7.5,col:'#2a4a7c',w:11},
  {u:[562,700,582,682,616,680,636,694],l:[562,700,580,712,616,712,636,694],x:598,y:700,r:13,p:7.5,col:'#2a4a7c',w:11}]},
 {pre:about(540,1000,{r:3}),a:[452,628].map(x=>({u:[x-46,772,x-34,728,x+34,728,x+46,772],l:[x-46,772,x-32,806,x+32,806,x+46,772],x,y:780,r:24,p:14,col:'#6b3a24',w:10}))},
 {pre:M(),a:[[470,792,36],[612,788,38]].map(([x,y,r])=>({u:[x-r,y,x-r*.8,y-r*.95,x+r*.8,y-r*.95,x+r,y],l:[x-r,y,x-r*.7,y+r*.72,x+r*.7,y+r*.72,x+r,y],x,y,r:11,p:11,w:9.5}))},
 {pre:M(),a:[
  {u:[446,682,460,670,492,669,512,686],l:[446,682,464,698,496,698,512,686],x:480,y:692,r:11.5,p:11.5,w:11},
  {u:[568,680,588,663,622,663,638,678],l:[568,680,588,696,622,694,638,678],x:600,y:689,r:11.5,p:11.5,w:11}]}];

// ------------------------------------------------------------------ soft light
const glows={};function glow(x,y,rx,ry,a,mode,rgb='255,170,84'){c.save();c.globalAlpha=clamp(a);c.globalCompositeOperation=mode||'screen';c.translate(x,y);c.scale(rx,ry);const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'rgba(255,214,130,1)');g.addColorStop(.35,`rgba(${rgb},.55)`);g.addColorStop(1,`rgba(${rgb},0)`);c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()}
let GRAIN;function mkGrain(){GRAIN=cnv(1080,1920);const g=GRAIN.getContext('2d'),d=g.createImageData(1080,1920);let s=9;for(let i=0;i<d.data.length;i+=4){s=(s*16807)%2147483647;const v=128+((s/2147483647)-.5)*150;d.data[i]=d.data[i+1]=d.data[i+2]=v;d.data[i+3]=26}g.putImageData(d,0,0)}
function flame(x,y,s,t,p){const l=1+.07*wob(t,9,p),b=5*wob(t,5,p);const f=(w,h,col)=>{c.beginPath();c.moveTo(x+b*h/60,y-h*l);c.bezierCurveTo(x-w,y-h*.45,x-w,y,x,y+8*s);c.bezierCurveTo(x+w,y,x+w,y-h*.45,x+b*h/60,y-h*l);c.fillStyle=col;c.fill()};c.save();c.filter='blur(3px)';f(27*s,100*s,'#ffa433');f(13*s,55*s,'#fff4cf');c.restore()}
function smoke(x,y,t,sigh){c.save();c.filter='blur(2.5px)';c.fillStyle='#fbeefa';
 [[1,0,24,.5],[.72,2.2,13,.42]].forEach(([h,p,w,a])=>{const n=46,A=[],B=[];const Hh=620*h;for(let i=0;i<=n;i++){const u=i/n,px=x+u*70*h+Math.sin(u*7.5-t*1.5+p)*(8+58*u)+Math.sin(u*3.1-t*.9+p)*30*u,py=y-u*Hh,ww=(w+sigh*16*Math.sin(u*PI))*Math.sin(Math.min(1,u*5)*PI/2)*(1-u*.75)*.5*(1+.3*Math.sin(u*9-t*2+p));A.push([px-ww,py]);B.push([px+ww,py])}
  const g=c.createLinearGradient(0,y,0,y-Hh);g.addColorStop(0,`rgba(251,238,250,${a+.15})`);g.addColorStop(.55,`rgba(251,238,250,${a})`);g.addColorStop(1,'rgba(251,238,250,0)');c.fillStyle=g;c.beginPath();A.concat(B.reverse()).forEach((q,i)=>i?c.lineTo(q[0],q[1]):c.moveTo(q[0],q[1]));c.fill()});c.restore()}

// ------------------------------------------------------------------ heads (used in the scenes and in the line-up at the end)
const HP=[[540,1010],[540,1010],[540,1120],[540,1040]];
function head(i,t,o={}){ // o: wide, look (0 reading..1 at us), brow
 const lt=t,look=o.look||0,wide=o.wide||0,br=o.brow||0,bl=blink(t,i+1)*(1-wide);
 const gx=[6,7,0,5][i],read=scan(t+i*.4);let ex=read*gx*(1-look),ey=[4,9,0,3][i]*(1-look)-look*[3,6,2,4][i];
 if(i===2){const d=io(Math.sin(t*1.7),-.25,.25);ex=lerp(-13,15,d)*(1-look);ey=0}
 const pose=[{r:1.1*wob(t,1.1)+(o.droop||0)*3.2,y:(o.droop||0)*14},{r:1.6*wob(t,1.4,1)-wide*2},{r:1.2*wob(t,2.1,2),y:3*Math.sin(t*3.1)},{r:1.1*wob(t,1,3)-look*2.2,y:-look*6}][i];
 withM(about(HP[i][0],HP[i][1],{r:pose.r,y:pose.y||0}),()=>{
  lay(i,'head');if(i===2)lay(2,'eyebags');
  withM(EYES[i].pre,()=>EYES[i].a.forEach(e=>eye(e,clamp(bl+(o.sleepy||0)*.35),wide,ex,ey)));
  if(i===0){withM(about(445,700,{y:2*wob(t,.9)-br*9,r:-br*4}),()=>lay(0,'browL'));withM(about(610,660,{y:3*wob(t,.8,2)-br*14,r:br*3}),()=>lay(0,'browR'));lay(0,'face2');
   const tip=[697,889];glow(tip[0],tip[1],34,34,.65+.35*wob(t,3),'screen');}
  if(i===1){lay(1,'specs');withM(about(540,680,{y:3*wob(t,1.2)-(br+wide)*13}),()=>lay(1,'brows'));lay(1,'face2');withM(about(546,905,{sy:.62+.3*(.5+.5*wob(t,1.6))+wide*.35,sx:1-wide*.08}),()=>lay(1,'mouth'));lay(1,'hair')}
  if(i===2){const q=4*wob(t,2.6);withM(about(480,740,{y:q-wide*8,r:-3-2*wob(t,1.3)}),()=>lay(2,'browL'));withM(about(600,740,{y:-q-wide*8,r:3+2*wob(t,1.6)}),()=>lay(2,'browR'));lay(2,'face2');const p=.5+.5*Math.sin(t*3.1);withM(about(542,995,{sx:.86+.2*p,sy:.8+.3*p}),()=>lay(2,'mouth'));
   for(const [x,y0,p0] of[[700,640,0],[428,690,1.7],[716,850,2.9]]){const u=((t+p0)/3.4)%1,y=y0+u*u*70,a=clamp(u*6)*clamp((1-u)*5),k=.9*clamp(u*5);c.save();c.globalAlpha=a;c.beginPath();c.moveTo(x,y-20*k);c.bezierCurveTo(x-14*k,y,x-10*k,y+14*k,x,y+14*k);c.bezierCurveTo(x+10*k,y+14*k,x+14*k,y,x,y-20*k);c.fillStyle='#d6ecff';c.fill();c.lineWidth=2.6;c.strokeStyle=K;c.stroke();c.restore()}}
  if(i===3){withM(about(470,640,{y:2*wob(t,1.1)-look*6}),()=>lay(3,'browL'));withM(about(610,620,{y:3*wob(t,.9,2)-br*13-look*10,r:-br*4}),()=>lay(3,'browR'));lay(3,'face2');
   withM(about(540,880,{r:1.3*wob(t,1.5,1)}),()=>lay(3,'beard'));lay(3,'lips');const tw=2.4*wob(t,1.7)+3*Math.max(0,Math.sin(t*2.1))**8*Math.sin(t*26)+br*4;withM(about(540,856,{r:tw}),()=>lay(3,'muL'));withM(about(540,856,{r:-tw}),()=>lay(3,'muR'))}
 })}

// ------------------------------------------------------------------ covers and plates
// each parent's front cover: static transform, hinged panel (x,y,w,h), and the plate (centre, height) printed on the page behind it
const coverFlat=(x,y,w,b)=>{const h=w*1.5;c.save();c.fillStyle=b.c;c.fillRect(x,y,w,h);c.fillStyle=CREAM;c.fillRect(x,y+h*.24,w,h*.52);c.beginPath();c.ellipse(x+w/2,y+h*.12,w*.15,h*.028,0,0,2*PI);c.fill();
 const dx=x+w/2,dy=y+h*.88,ds=w*.07;c.beginPath();c.moveTo(dx,dy-ds);c.lineTo(dx+ds,dy);c.lineTo(dx,dy+ds);c.lineTo(dx-ds,dy);c.closePath();c.fill();
 const fs=w*.11;c.font=`700 ${fs}px ${CABIN}`;c.letterSpacing='0.02em';const L=[];let cur='';for(const wd of b.t.toUpperCase().split(' ')){const q=cur?cur+' '+wd:wd;if(c.measureText(q).width>w*.84&&cur){L.push(cur);cur=wd}else cur=q}L.push(cur);
 c.fillStyle=INK;c.textAlign='center';c.textBaseline='alphabetic';if(w>=60)L.forEach((l,i)=>c.fillText(l,x+w/2,y+h*.5+(i-(L.length-1)/2)*fs*1.2+fs*.35));c.letterSpacing='0px';c.lineWidth=Math.max(1.5,w*.014);c.strokeStyle=INK;c.strokeRect(x,y,w,h);c.restore()};
const HELD=[M().multiply(about(540,1700,{r:2.5})).translate(0,24),M().multiply(about(540,1700,{r:-2})).translate(0,10)];
const PL=[ // index = parent scene + 1
 {st:M(),x:330,y:815,w:420,h:630,cx:544,cy:1130,ph:560,D:1500},
 {st:HELD[0],x:566,y:1470,w:320,h:422,cx:724,cy:1682,ph:322,D:1150},
 {st:HELD[1],x:566,y:1470,w:320,h:422,cx:724,cy:1682,ph:322,D:1150},
 {st:about(380,250,{r:-7}),x:304,y:108,w:178,h:292,cx:391,cy:254,ph:250,D:640}];
const heldPath=()=>{c.beginPath();c.moveTo(884,1492);c.bezierCurveTo(760,1468,640,1474,560,1506);c.lineTo(560,1886);c.bezierCurveTo(640,1858,760,1852,880,1874);c.closePath()};
function panels(){PL.forEach((p,i)=>{const q=4,e=cnv(p.w*q,p.h*q),o=c;c=e.getContext('2d');c.scale(q,q);c.translate(-p.x,-p.y);
 if(i===0)coverFlat(p.x,p.y,p.w,FILM.path[0]);else{const inv=p.st.inverse();c.save();if(i<3){heldPath();c.lineWidth=9;c.lineJoin='round';c.clip()}withM(inv,()=>lay(i-1,'book'));c.restore();if(i<3){heldPath();c.lineWidth=7;c.strokeStyle=K;c.stroke()}}
 p.front=e;
 const b=cnv(p.w*q,p.h*q);c=b.getContext('2d');c.drawImage(e,0,0);c.globalCompositeOperation='source-in';c.fillStyle='#e9dcc0';c.fillRect(0,0,b.width,b.height);c.globalCompositeOperation='source-over';c.scale(q,q);c.translate(-p.x,-p.y);c.lineWidth=i===3?5:7;c.strokeStyle=K;if(i===0||i===3)c.strokeRect(p.x+3,p.y+3,p.w-6,p.h-6);else{heldPath();c.stroke()}p.back=b;c=o})}
// the cover swinging open on its left edge, in strips, with real perspective
function flip(p,phi){const n=40,co=Math.cos(phi),si=Math.sin(phi),im=co>=0?p.front:p.back,iw=im.width/n;const pos=u=>{const X=u*p.w*co,Z=u*p.w*si,f=p.D/(p.D-Z*.8);return[p.x+X*f,f]};
 for(let k=0;k<n;k++){const j=co>=0?k:k,a=pos(j/n),b=pos((j+1)/n),f=(a[1]+b[1])/2,x0=Math.min(a[0],b[0]),w=Math.abs(b[0]-a[0]);if(w<.02)continue;const h=p.h*f,y=p.cy+(p.y-p.cy)*f;
  c.drawImage(im,j*iw,0,iw,im.height,x0-.35,y,w+.7,h);}
 const sh=co>=0?.36*si:.16*si;if(sh>.01){const e=pos(1);c.save();c.globalAlpha=sh;c.fillStyle='#2a1020';c.beginPath();c.moveTo(p.x,p.y+4);c.lineTo(e[0],p.cy+(p.y+6-p.cy)*e[1]);c.lineTo(e[0],p.cy+(p.y+p.h-6-p.cy)*e[1]);c.lineTo(p.x,p.y+p.h-4);c.closePath();c.fill();c.restore()}}
const plateM=p=>p.st.multiply(M().translate(p.cx,p.cy).scale(p.ph/H).translate(-W/2,-H/2));
// the camera going into a plate: a zoom about its fixed point, exact at s=1. depth <1 lags behind, for parallax
function view(m,s,d=1){const sc=Math.hypot(m.a,m.b),th=Math.atan2(m.b,m.a);const ar=m.a,ai=m.b,dr=1-ar,di=-ai,q=dr*dr+di*di,fx=(m.e*dr+m.f*di)/q,fy=(m.f*dr-m.e*di)/q;return M().translate(fx,fy).rotate(-th*180/PI*s*d).scale(Math.exp(-Math.log(sc)*s*d)).translate(-fx,-fy)}
const BUF=[0,1,2,3].map(()=>cnv(W,H));const BLOB=cnv(W,H);
function plate(p,k,t,s){ // the page behind the cover, with reader k printed on it
 const op=io(s,.2,.62);if(op<=0)return;
 c.save();if(p===PL[1]||p===PL[2]){heldPath();}else{c.beginPath();c.rect(p.x+4,p.y+4,p.w-8,p.h-8)}c.fillStyle='#f7efdc';c.fill();c.lineWidth=p===PL[3]?4:6;c.strokeStyle=K;c.stroke();c.restore();
 const B=BUF[k],o=c;c=B.getContext('2d');c.setTransform(1,0,0,1,0,0);scene(k,t,0);c=o;
 const w=p.ph*W/H,x=p.cx-w/2,y=p.cy-p.ph/2,fl=io(s,.4,.88);
 if(fl<1){c.save();c.globalCompositeOperation='multiply';c.filter='grayscale(1) contrast(1.55) brightness(1.22) sepia(.55)';c.drawImage(B,x,y,w,p.ph);c.restore()}
 if(fl>0){c.save();c.beginPath();if(fl<1){const R=fl*p.ph*.66,fx=p.cx,fy=p.cy-p.ph*.12;for(let i=0;i<=72;i++){const a=i/72*2*PI,r=R*(1+.09*Math.sin(a*5+1)+.06*Math.sin(a*9+t*2)+.04*Math.sin(a*17));const X=fx+Math.cos(a)*r,Y=fy+Math.sin(a)*r;i?c.lineTo(X,Y):c.moveTo(X,Y)}c.clip()}c.drawImage(B,x,y,w,p.ph);c.restore()}
 if(s<1){c.save();c.globalAlpha=1-io(s,.8,1);c.lineWidth=p.ph*.005;c.strokeStyle=K;c.strokeRect(x,y,w,p.ph);c.restore()}
 if(s<.97)flip(p,op*PI*.93)}

// ------------------------------------------------------------------ the scenes
function finish(i,al=1){if(al<=0)return;c.save();c.globalAlpha=al;finish0(i,al);c.restore()}
function finish0(i,al){const g=c.createRadialGradient(540,864,1056,540,864,1440);c.save();const v=c.createRadialGradient(540,864,700,540,864,1330);v.addColorStop(0,'rgba(10,6,32,0)');v.addColorStop(1,'rgba(10,6,32,.55)');c.fillStyle=v;c.fillRect(-60,-60,1200,2040);c.restore();
 const L=[[110,850,470,640,.42],[980,1060,480,640,.46],[1000,900,460,700,.42],[990,1080,470,620,.4]][i];glow(L[0],L[1],L[2],L[3],L[4]*al,'soft-light');c.save();c.globalCompositeOperation='overlay';c.drawImage(GRAIN,0,0);c.restore()}
const camIdle=(i,t)=>{const lt=t-START[i];const z=1.035+.045*io(lt,-1,7.5);return about(540,1500,{x:5*wob(t,.5,i),y:0,sx:z,sy:z})};
const loc=(i,t)=>t-START[i];
function mBook(i,t){const br=Math.sin(t*1.9+i);if(i===2){const g=spr(t,BUBBLE,.9,.5);return about(470,500,{y:5*wob(t,1.3),sx:Math.max(.001,g),sy:Math.max(.001,g)})}return about(540,1760,{y:-3+3*br+(FIGY[i]),r:.5*wob(t,1.1,i)})}
const FIGY=[26,34,0,30];
function childM(i,t){return camIdle(i,t).multiply(mBook(i,t)).multiply(plateM(PL[i+1]))}
function scene(i,t,s){ // draws reader i; s = how far the camera has gone into that reader's book
 const lt=loc(i,t),C=camIdle(i,t),m=i<3?childM(i,t):M(),V=d=>(s>0?view(m,s,d):M()).multiply(C);
 const rew=t>T.rew[0]-.05,wideR=rew?1:0,br=Math.sin(t*1.9+i);
 const push=i<3?io(t,T.push[i+1]-.1,T.push[i+1]+.7):0;const fig=V(1).multiply(M().translate(0,FIGY[i]));
 const body=about(540,1920,{sy:1+.0045*br,sx:1+.0015*br}),hd=M().translate(0,-3.5*br);
 const par=(d,x,y)=>V(d).multiply(M().translate(x||0,y||0));
 if(i===0){withM(par(.8,6*wob(t,.45)),()=>{lay(0,'bg');glow(250,800,300,300,.35+.08*wob(t,1),'screen');
   for(let k=0;k<9;k++){const a=clamp(.5+.9*Math.sin(t*(.7+k*.13)+k*2.4));c.save();c.globalAlpha=a*.7;c.filter='blur(5px)';c.fillStyle='#ffd98c';const X=[62,232,262,820,874,1010,718,96,846][k],Y=[640,508,596,372,458,560,640,770,590][k];c.fillRect(X,Y,14,22);c.restore()}});
  withM(par(.9,3*wob(t,.45)),()=>lay(0,'chair'));
  const dr=io(lt,1.6,2.8)*(1-push)*(1-wideR);
  withM(fig,()=>{withM(body,()=>lay(0,'body'));withM(hd,()=>{head(0,t,{droop:dr,sleepy:dr,brow:io(lt,.5,1)*(1-dr)*.8+push,wide:push*.5+wideR*.8,look:wideR});
    c.save();c.globalAlpha=1;smoke(706+dr*-6,930+dr*18,t,dr*io(lt,1.8,2.4)*(1-io(lt,3.4,4.4)));c.restore()})})}
 if(i===1){withM(par(.8,6*wob(t,.45)),()=>{lay(1,'bg');glow(820,900,700,700,.05+.05*wob(t,2.3),'screen');const g=.94+.1*io(lt,.2,3.6);withM(about(290,1200,{sx:g,sy:g*(1+.012*wob(t,1.2)),r:1.5*wob(t,.7)}),()=>{c.save();c.globalAlpha=.55+.45*io(lt,0,2);lay(1,'avenger');c.restore()})});
  withM(par(.92,2*wob(t,.45)),()=>{glow(960,1090,380,380,.8+.12*wob(t,7),'screen');flame(960,1222,1,t,1);lay(1,'lamp');});
  withM(fig,()=>{withM(body,()=>lay(1,'body'));withM(hd,()=>head(1,t,{brow:io(lt,1.2,1.7)*(1-io(lt,3,3.6)),wide:Math.max(push*.8,wideR,.5*io(lt,2,2.4)*(1-io(lt,3.2,3.8))),look:wideR}))})}
 if(i===2){withM(par(.8,6*wob(t,.45)),()=>{lay(2,'bg');glow(930,560,260,260,.22+.12*wob(t,5),'screen');withM(about(895,1200,{x:26*wob(t,.8),r:1.5*wob(t,.8)}),()=>lay(2,'bandit'));lay(2,'bars')});
  withM(fig,()=>{withM(body,()=>lay(2,'body'));withM(hd,()=>head(2,t,{wide:Math.max(wideR,.8*io(t,BUBBLE,BUBBLE+.3)),look:Math.max(wideR,0)}));
   const pat=(p)=>{const u=((t*1.15+p)%1);return Math.max(0,Math.sin(u*2*PI))**2};const a=pat(0),b=pat(.5);
   withM(about(100,1900,{x:-10*a,y:-26*a,r:-3*a+wob(t,1)}),()=>lay(2,'handL'));withM(about(980,1900,{x:10*b,y:-26*b,r:3*b-wob(t,1.1)}),()=>lay(2,'handR'))});
  const g=spr(t,BUBBLE,.9,.5);if(g>.01){for(const [x,y,r,d] of[[478,536,14,-.28],[452,488,24,-.14]]){const q=spr(t,BUBBLE+d,.5);if(q>0)withM(V(1),()=>{c.beginPath();c.arc(x,y+4*wob(t,1.5,x),r*q,0,2*PI);c.fillStyle='#fdf6ff';c.fill()})}
   withM(V(1).multiply(mBook(2,t)),()=>{lay(2,'cloud');lay(2,'book')})}}
 if(i===3){withM(par(.8,6*wob(t,.45)),()=>{lay(3,'bg');withM(about(768,756,{r:t*14}),()=>lay(3,'blades'))});
  withM(par(.92,2*wob(t,.45)),()=>{glow(965,1010,430,430,.85+.12*wob(t,7),'screen');lay(3,'candle');flame(966,1066,1,t,2)});
  const up=io(t,T.rew[0]-1.15,T.rew[0]-.7);
  withM(fig,()=>{withM(body,()=>lay(3,'body'));withM(hd,()=>head(3,t,{look:up,brow:Math.max(io(lt,1.6,2)*(1-io(lt,3,3.5)),up)}))})}
 if(i!==2)withM(V(1).multiply(mBook(i,t)),()=>{
   // a page going over, seen above the top edge
   const u=(lt-(i===0?1.0:i===1?.9:1.3))/.95;if(u>0&&u<1){const a=PI*io(u,0,1),x=540+330*Math.cos(a),y=1492-95*Math.sin(a);const S0=i<2?HELD[i]:M();withM(S0,()=>{c.beginPath();c.moveTo(540,1496);c.quadraticCurveTo(lerp(540,x,.45),y-46*Math.sin(a),x,y);c.lineTo(x,1530);c.lineTo(540,1530);c.closePath();c.fillStyle='#fff6e2';c.fill();c.lineWidth=5;c.strokeStyle=K;c.stroke()})}
   lay(i,'book');lay(i,'handL')});
 withM(V(1),()=>finish(i,1-io(s,.12,.4)));
 if(i<3&&s>.2)withM(V(1).multiply(mBook(i,t)).multiply(PL[i+1].st),()=>plate(PL[i+1],i+1,t,s));
 if(i!==2){const go=i<3?io(s,.12,.42):0;withM(V(1).multiply(mBook(i,t)).multiply(about(980,1700,{x:go*330,y:go*60,r:go*18})),()=>lay(i,'handR'))}}

// ------------------------------------------------------------------ the cream pages: question, line-up, network, logo
const q2=(a,b,d,t)=>{const s=1-t;return[s*s*a[0]+2*s*t*b[0]+t*t*d[0],s*s*a[1]+2*s*t*b[1]+t*t*d[1]]};
function dashed(f,upto,col,lw,d,g,al=1){if(upto<=0)return;c.save();c.beginPath();for(let i=0;i<=60;i++){const p=f(i/60*upto);i?c.lineTo(p[0],p[1]):c.moveTo(p[0],p[1])}c.setLineDash([d,g]);c.lineWidth=lw;c.strokeStyle=col;c.globalAlpha=al;c.stroke();c.restore()}
function little(x,y,u,r,sx=1,sy=1,al=1){c.save();c.translate(x,y);c.rotate(r);c.scale(sx,sy);c.globalAlpha=al;c.beginPath();c.rect(-4*u,-5.8*u,8*u,11.6*u);c.fillStyle=RUST;c.fill();c.lineWidth=1.9*u;c.strokeStyle=INK;c.stroke();c.beginPath();c.moveTo(-1.7*u,-5.8*u);c.lineTo(-1.7*u,5.8*u);c.lineWidth=1.5*u;c.stroke();c.restore()}
const tw=(s,f)=>{c.font=f;return c.measureText(s).width};
function text(s,x,y,f,col,al=1,ls='0px',align='left'){c.save();c.font=f;c.fillStyle=col;c.globalAlpha*=al;c.letterSpacing=ls;c.textAlign=align;c.fillText(s,x,y);c.restore()}
// lines of words that spring up one after another; returns each word's end for the little book to land on
function words(lines,cy,fs,t,t0,step,hot,al=1){const f=w=>(w===hot?'italic ':'')+fs+'px '+SERIF,sp=fs*.24,E=[];let k=0;lines.forEach((ln,li)=>{const ws=ln.split(' '),tot=ws.reduce((a,w)=>a+tw(w,f(w)),0)+sp*(ws.length-1);let x=W/2-tot/2;const y=cy+li*fs*1.08;ws.forEach(w=>{const a=spr(t,t0+k*step,.55);const ww=tw(w,f(w));if(a>0)text(w,x,y+(1-a)*46,f(w),w===hot?RUST:INK,clamp(a*1.5)*al);E.push([x+ww+6,y-fs*.98,x+ww/2]);x+=ww+sp;k++})});return E}
function hopPath(pts,t){ // pts: [x,y,time]; the little book's hops with squash on landing
 let p=pts[0];if(t<=p[2])return{x:p[0],y:p[1],r:.66,sx:1,sy:1};for(let i=1;i<pts.length;i++){const a=pts[i-1],b=pts[i],d=Math.min(.42,b[2]-a[2]);if(t<b[2]){const u=clamp((t-(b[2]-d))/d),v=u*u*(3-2*u),q=q2(a,[(a[0]+b[0])/2,Math.min(a[1],b[1])-120],b,v),s=.16*Math.sin(PI*v);return{x:q[0],y:q[1],r:.66+v*2*PI*(b[3]||0),sx:1-s*.5,sy:1+s}}}
 p=pts[pts.length-1];const x=t-p[2],s=.3*Math.exp(-9*x)*Math.cos(26*x);return{x:p[0],y:p[1],r:.66,sx:1+s*.7,sy:1-s}}
function pageM1(){return plateM(PL[0])}
function cream(t,s){ // S=-1: the title page
 c.fillStyle=PAPER;c.fillRect(0,0,W,H);const p=PL[0],V=s>0?view(pageM1(),s):M(),back=t>20;
 withM(V,()=>{
  if(!back){const E=words(['What do book','characters','read?'].slice(0,3),360,138,t,-.12,.14,'read?');
   const cv=spr(t,1.35,.8,.6);
   if(cv>0){withM(about(540,1130,{y:(1-cv)*900,r:(1-cv)*-9}),()=>{c.fillStyle='rgba(20,20,20,.13)';c.fillRect(p.x+20,p.y+20,p.w,p.h);if(s<=.2)coverFlat(p.x,p.y,p.w,FILM.path[0]);else plate(p,0,t,s)})}
   const h=hopPath([[-60,200,-.1],[E[0][0]-6,E[0][1]-22,.28],[E[2][0],E[2][1]-14,.62],[E[3][0],E[3][1]-10,.96],[E[4][0],E[4][1],1.35],[640,p.y-44,2.15,1]],t);little(h.x,h.y,8,h.r,h.sx,h.sy,1-io(s,.1,.25))}
  else{c.fillStyle='rgba(20,20,20,.13)';c.fillRect(p.x+20,p.y+20,p.w,p.h);if(s<=.2)coverFlat(p.x,p.y,p.w,FILM.path[0]);else plate(p,0,t,s)}})}

// the four readers looking out from behind their books
const GW=250,GP=[[275,880],[805,880],[275,1500],[805,1500]],HT=[[352,968],[318,975],[372,1128],[340,935]];
const G0=T.grid,POP=[G0,G0+.75,G0+1.4,G0+2.05];
const side=(k,d)=>[GP[k][0]+d*(GW/2+50),GP[k][1]];
const LINK=[[side(0,1),[540,770],side(1,-1)],[side(1,-1),[650,1270],side(2,1)],[side(2,1),[540,1390],side(3,-1)]];
let NT;function net(){const s=FILM.stars,idx=FILM.path.map(p=>p.star),P=FILM.torus.P,PY=FILM.torus.PY;const wr=(d,p)=>d-p*Math.round(d/p);const x0=s.x[idx[0]],y0=s.y[idx[0]];const pts=idx.map(i=>[wr(s.x[i]-x0,P),wr(s.y[i]-y0,PY)]),mx=pts.reduce((a,p)=>a+p[0],0)/4,my=pts.reduce((a,p)=>a+p[1],0)/4;NT={wr,P,PY,cx:x0+mx,cy:y0+my,idx,n:s.x.length,s,k:Math.min(620/Math.max(...pts.map(p=>Math.abs(p[0]-mx)*2),60),820/Math.max(...pts.map(p=>Math.abs(p[1]-my)*2),60),3)}}
const ARC=[[4,30],[30,-8],[58,23]];let LK;function lock(){const u=3.6,fs=136,gap=26,wm=tw('BookJumpr',fs+'px '+SERIF),w=62*u+gap+wm,x=540-w/2,y=960+fs*.05;LK={u,fs,x,my:y-22*u-fs*.12,wx:x+62*u+gap,wy:y+fs*.24,y};LK.P=a=>{const p=q2(ARC[0],ARC[1],ARC[2],a);return[LK.x+p[0]*u,LK.my+p[1]*u]}}
function outro(t){c.fillStyle=PAPER;c.fillRect(0,0,W,H);
 const gone=io(t,T.net-.25,T.net+.55),TN=T.net,bk=GW;
 const kz=lerp(NT.k,1.25,io(t,TN+.4,TN+2.1)),sx=i=>540+NT.wr(NT.s.x[i]-NT.cx,NT.P)*kz,sy=i=>960+NT.wr(NT.s.y[i]-NT.cy,NT.PY)*kz;
 // the whole library blooms round the four, then gathers into the logo
 if(t>TN){const reach=io(t,TN+.15,TN+1.4)*1300,fade=1-io(t,TN+1.7,TN+2.3);for(let i=0;i<NT.n;i++){const x=sx(i),y=sy(i);if(x<-20||x>1100||y<-20||y>1940)continue;const big=NT.s.d[i]>=4,g=big?io(t,TN+1.55+(i%7)*.04,TN+2.35+(i%7)*.04):0,a=clamp((reach-Math.hypot(x-540,y-960))/240)*(big?1-io(t,TN+2.35,TN+2.7):fade);if(a<=0)continue;const q=LK.P((i%64+.5)/64),r=(.9+Math.sqrt(NT.s.d[i])*.42)*1.35;c.globalAlpha=a*(NT.s.d[i]<=1?.4:.88);c.beginPath();c.arc(lerp(x,q[0],g),lerp(y,q[1],g),lerp(r,LK.u,g),0,2*PI);c.fillStyle=g>.85?INK:(FILM.palette[NT.s.c[i]]||FILM.misc);c.fill()}c.globalAlpha=1}
 words(['Where does','your book lead?'],215,122,t,G0+.5,.13,'your',1-gone);
 const grow=k=>io(t,POP[k+1]-.55,POP[k+1]+.02);
 const fr=1-io(t,TN+1.5,TN+2);
 for(let k=0;k<3;k++){const a=[sx(NT.idx[k]),sy(NT.idx[k])],b=[sx(NT.idx[k+1]),sy(NT.idx[k+1])],L=LINK[k],m=[(a[0]+b[0])/2,Math.min(a[1],b[1])-60];const f=u=>{const p=q2(L[0],L[1],L[2],u),q=q2(a,m,b,u);return[lerp(p[0],q[0],gone),lerp(p[1],q[1],gone)]};dashed(f,grow(k),RUST,5,11,10,fr)}
 for(let k=0;k<4;k++){const g=k?spr(t,POP[k],.75,.55):1;if(g<=0)continue;const st=k?0:io(t,T.rew[1]+.02,G0+.6);let x=GP[k][0],y=GP[k][1],w=GW*g;if(!k){x=lerp(540,x,st);y=lerp(1130,y,st);w=lerp(420,GW,st)}
  const nx=sx(NT.idx[k]),ny=sy(NT.idx[k]);x=lerp(x,nx,gone);y=lerp(y,ny,gone);w=lerp(w,20,gone);const top=y-w*.75;
  // the reader pops up from behind
  const pk=Math.min(1,spr(t,(k?POP[k]:G0+.5)+.34,.7,.75))*(1-io(t,TN-.45,TN-.1));if(pk>.01&&gone<.3){const sc=.42*w/250*1.0;c.save();c.beginPath();c.rect(x-300,0,600,top+w*.3);c.clip();c.translate(x,top+16+(1-pk)*330);c.scale(sc,sc);c.translate(-540,-HT[k][1]-(k===3?40:0));head(k,t+k*.7,{look:1,brow:.6*io(t,POP[k]+.9,POP[k]+1.2),wide:0});c.restore()}
  if(gone<1){c.save();c.translate(x,y);c.rotate((k?(1-g)*.3:0)+.012*wob(t,1.3,k));c.fillStyle=`rgba(20,20,20,${.13*(1-gone)})`;c.fillRect(-w/2+10,-w*.75+10,w,w*1.5);coverFlat(-w/2,-w*.75,w,FILM.path[k]);c.restore()}
  const da=io(t,TN+.35,TN+.6)*(1-io(t,TN+1.6,TN+2.1));if(da>0){c.globalAlpha=da;c.beginPath();c.arc(nx,ny,15,0,2*PI);c.fillStyle=FILM.path[k].c;c.fill();c.lineWidth=3;c.strokeStyle=INK;c.stroke();c.globalAlpha=1}}
 // the little book walks the chain, then goes home to the logo
 const L0=[sx(NT.idx[3]),sy(NT.idx[3])],HOME=[LK.x+57*LK.u,LK.my+22*LK.u];let p=null,r=.66,u=7,sq=0;
 if(t<TN){for(let k=2;k>=0;k--)if(t>=POP[k+1]-.55){p=q2(...LINK[k],grow(k));sq=t-POP[k+1];break}if(t>POP[3]+.02){p=LINK[2][2]}}
 else{const a=LINK[2][2],b1=io(t,TN-.0,TN+.55),b2=io(t,TN+1.6,TN+2.45);p=[lerp(a[0],L0[0],b1),lerp(a[1],L0[1]-26,b1)];if(b2>0)p=q2(p,[(p[0]+HOME[0])/2,Math.min(p[1],HOME[1])-260],HOME,b2);r=.663+b2*2*PI;u=lerp(lerp(7,4.4,b1),LK.u,b2)}
 if(p&&t>G0+.05){const app=Math.max(.01,spr(t,G0+.05,.45));const s=sq>0&&sq<.45?.28*Math.exp(-9*sq)*Math.cos(26*sq):0;if(t>=T.logo+.0){const a=io(t,T.logo+.1,T.logo+.6);dashed(LK.P,1,INK,2*LK.u,3*LK.u,3.4*LK.u,a);c.globalAlpha=a;c.beginPath();c.arc(LK.x+4*LK.u,LK.my+30*LK.u,2.4*LK.u,0,2*PI);c.fillStyle=INK;c.fill();c.globalAlpha=1;
   const f=LK.fs+'px '+SERIF;let x=LK.wx;'BookJumpr'.split('').forEach((ch,j)=>{const a=spr(t,T.logo+.25+j*.045,.6);if(a>0)text(ch,x,LK.wy+(1-a)*LK.fs*.45,f,INK,clamp(a*1.6));x+=tw(ch,f)});const a2=spr(t,T.logo+.95,.7);if(a2>0)text(FILM.end,540,LK.y+200+(1-a2)*26,'500 44px '+MONO,RUST,clamp(a2*1.4),'0.06em','center')}
  little(p[0],p[1],u*app,r,1+s*.7,1-s)}}

// ------------------------------------------------------------------ quote cards: the site's own words, the next book marked
const Q=[FILM.hops[0].quote,FILM.hops[1].quote,FILM.hops[2].quote,'Many an argument did he have … as to which had been the better knight, Palmerin of England or Amadis of Gaul.'];
const HOT=[/A Portrait[^”]*/,/THE COUNT OF MONTE CRISTO/,/Don Quixote/,/Amadis of Gaul/];let QL;
function layoutCards(){QL=Q.map((s,i)=>{s='“'+s.replace(/[“”"]/g,m=>m).replace(/"([^"]*)"/g,'‘$1’').replace(/“([^”]*)”/g,'‘$1’')+'”';const m=s.match(HOT[i]),h0=m.index,h1=h0+m[0].length,fs=52,f=fs+'px '+SERIF,mw=860,sp=tw(' ',f);let x=0,l=0,pos=0;const ws=s.split(' ').map(w=>{const ww=tw(w,f);if(x+ww>mw){x=0;l++}const o={w,x,l,ww,hot:pos<h1&&pos+w.length>h0};x+=ww+sp;pos+=w.length+1;return o});return{ws,fs,f,sp,lh:56,h:104+(l+1)*56+22}})}
function card(i,t){const[a,b]=CARD[i];const g=spr(t,a,.7,.62),o=io(t,b,b+.35);if(g<=0||o>=1)return;const q=QL[i],bk=FILM.path[i],x=70,y=84,w=940,h=q.h;c.save();c.globalAlpha=clamp(g*1.6)*(1-o);withM(about(540,y+h/2,{y:(1-g)*-90-o*70,sx:.9+.1*g,sy:.9+.1*g}),()=>{
 c.beginPath();c.roundRect(x+11,y+11,w,h,26);c.fillStyle=INK;c.fill();c.beginPath();c.roundRect(x,y,w,h,26);c.fillStyle='#fdfcf9';c.fill();c.lineWidth=4.5;c.strokeStyle=INK;c.stroke();
 coverFlat(x+42,y+24,44,{t:'',c:bk.c});text(bk.t,x+106,y+54,'40px '+SERIF,INK);text(bk.a.toUpperCase(),x+107,y+82,'400 21px '+MONO,'#77726a',1,'0.08em');
 const n=q.ws.length,hl=io(t,a+.45+n*.075,a+1.0+n*.075),hs=q.ws.filter(z=>z.hot),rows=[...new Set(hs.map(z=>z.l))];const tot=rows.reduce((A,r)=>{const z=hs.filter(k=>k.l===r);return A+z[z.length-1].x+z[z.length-1].ww-z[0].x},0);let done=hl*tot;
 rows.forEach(r=>{const z=hs.filter(k=>k.l===r),X=x+42+z[0].x,len=z[z.length-1].x+z[z.length-1].ww-z[0].x,d=clamp(done,0,len);done-=d;const Y=y+104+q.fs*.78+r*q.lh;if(d>0){c.fillStyle='#f0cdbf';c.fillRect(X-4,Y-q.fs*.72,d+8,q.fs*.94);c.fillStyle=RUST;c.fillRect(X-4,Y+q.fs*.2,d+8,4)}});
 q.ws.forEach((z,k)=>{const e=out(t,a+.25+k*.075,a+.55+k*.075);if(e>0)text(z.w,x+42+z.x,y+104+q.fs*.78+z.l*q.lh+(1-e)*12,q.f,z.hot&&hl>.5?'#8f2f16':INK,e)})});c.restore()}

// ------------------------------------------------------------------ one frame
function draw(t){c.setTransform(1,0,0,1,0,0);c.globalAlpha=1;c.globalCompositeOperation='source-over';
 if(t>=T.rew[1]+.02)return outro(t);
 const S=camS(t),i=Math.min(3,Math.floor(S+1e-6)),s=clamp(S-i);
 if(i<0)cream(t,s<1e-4?0:s);else{scene(i,t,s<1e-4?0:s);card(i,t)}}
let ACC;
window.seek=t=>{const v=Math.abs(camS(t+.017)-camS(t-.017))/.034;c=MAIN;const n=v>.3?Math.min(16,4+Math.ceil(v*8)):1;if(n===1)return draw(t);
 // fast camera: average a few moments inside the frame, like a shutter
 ACC=ACC||cnv(W,H);const o=MAIN;for(let k=0;k<n;k++){c=ACC.getContext('2d');draw(t+(k/n-.5)*.0167);o.setTransform(1,0,0,1,0,0);o.globalCompositeOperation='source-over';o.globalAlpha=1/(k+1);o.drawImage(ACC,0,0)}o.globalAlpha=1;c=MAIN};
window.DUR=T.end;
window.ready=(async()=>{await Promise.all(['138px '+SERIF,'italic 138px '+SERIF,'400 21px '+MONO,'500 44px '+MONO,'700 40px '+CABIN].map(f=>document.fonts.load(f)));if(!document.fonts.check('20px '+SERIF))throw Error('fonts missing');await load();mkGrain();panels();net();lock();layoutCards();return 1})();
