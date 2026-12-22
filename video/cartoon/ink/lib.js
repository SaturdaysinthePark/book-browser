const NS='http://www.w3.org/2000/svg';const svg=document.getElementById('s');let cur=svg;
let seed=7;const rnd=()=>{seed=(seed*16807)%2147483647;return seed/2147483647};const rr=(a,b)=>a+(b-a)*rnd();
function el(t,a,p){const e=document.createElementNS(NS,t);for(const k in a)e.setAttribute(k,a[k]);(p||cur).appendChild(e);return e}
function G(a,f){const p=cur;cur=el('g',a||{});const g=cur;f();cur=p;return g}
function fill(d,c,a){return el('path',Object.assign({d,fill:c},a||{}))}
const probe=el('path',{d:'M0 0',fill:'none'});
const MX=d=>{let i=0;return d.replace(/-?\d+(\.\d+)?/g,n=>(i++%2?n:1080-n))}; // mirror (absolute, no H/V)
function pts(d,step){probe.setAttribute('d',d);const L=probe.getTotalLength(),n=Math.max(4,Math.ceil(L/(step||6))),o=[];for(let i=0;i<=n;i++){const p=probe.getPointAtLength(L*i/n);o.push([p.x,p.y])}return o}
// brush line: fat = where along the stroke it is widest; t0/t1 = end thickness (fraction)
function ink(d,w,o){o=Object.assign({c:'#120a10',fat:.45,t0:.12,t1:.05},o||{});const P=pts(d),n=P.length-1,A=[],B=[];const ph=rr(0,6);
 for(let i=0;i<=n;i++){const a=P[Math.max(0,i-1)],b=P[Math.min(n,i+1)];let x=b[0]-a[0],y=b[1]-a[1];const l=Math.hypot(x,y)||1;const t=i/n;
  let k=t<o.fat?o.t0+(1-o.t0)*Math.sin(t/o.fat*Math.PI/2):o.t1+(1-o.t1)*Math.cos((t-o.fat)/(1-o.fat)*Math.PI/2);
  k*=1+.13*Math.sin(t*n*.13+ph);const h=w*k/2;A.push([P[i][0]-y/l*h,P[i][1]+x/l*h]);B.push([P[i][0]+y/l*h,P[i][1]-x/l*h])}
 return fill('M'+A.concat(B.reverse()).map(p=>p[0].toFixed(1)+' '+p[1].toFixed(1)).join('L')+'Z',o.c,o.op?{opacity:o.op}:{})}
function ink2(d,w,o){ink(d,w,o);ink(MX(d),w,o)}
let cid=0;function clip(d,f,a){const id='c'+cid++;const c=el('clipPath',{id},svg);el('path',{d},c);return G(Object.assign({'clip-path':`url(#${id})`},a||{}),f)}
// scatter short brush marks inside a shape; dir(x,y) gives the angle in degrees
function marks(d,n,dir,len,w,c,op){probe.setAttribute('d',d);const b=probe.getBBox(),S=[];let g=0;while(S.length<n&&g++<n*20){const p=svg.createSVGPoint();p.x=rr(b.x,b.x+b.width);p.y=rr(b.y,b.y+b.height);if(probe.isPointInFill(p))S.push([p.x,p.y])}
 for(const [x,y] of S){const a=(dir(x,y)+rr(-9,9))*Math.PI/180,l=rr(len[0],len[1]),q=rr(-.12,.12)*l;const dx=Math.cos(a)*l/2,dy=Math.sin(a)*l/2;ink(`M${x-dx} ${y-dy}Q${x-dy/l*q*2} ${y+dx/l*q*2} ${x+dx} ${y+dy}`,rr(w[0],w[1]),{c,op})}}

// start a named layer: everything drawn after this goes into it, until the next LAY. bake.cjs renders each to its own PNG.
function LAY(name,transform){cur=el('g',Object.assign({'data-l':name},transform?{transform}:{}),svg);return cur}
