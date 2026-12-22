// node bake.cjs  : renders every layer of every scene to layers/<scene>-<layer>.png (cropped, 2x) + layers/index.json
const {chromium}=require('playwright');const fs=require('fs'),path=require('path');
const out=path.join(__dirname,'../../out/layers');fs.mkdirSync(out,{recursive:true});
const only=process.argv[2];const SC=['amory','stephen','danglars','quixote'].filter(s=>!only||s===only);
(async()=>{const b=await chromium.launch();const f=path.join(out,'index.json');const idx=fs.existsSync(f)?JSON.parse(fs.readFileSync(f)):{};
 for(const s of SC){idx[s]=[];
  for(const dsf of[1,2,4]){const p=await b.newPage({viewport:{width:1080,height:1920},deviceScaleFactor:dsf});p.on('pageerror',e=>console.log(s,e.message));
   await p.goto('file://'+__dirname+'/page.html?who='+s);await p.evaluate(()=>document.fonts.ready);
   // room round the frame, so nothing that hangs off the edge is cut
   await p.evaluate(()=>{document.body.style.background='transparent'});
   const names=await p.$$eval('[data-l]',g=>g.map(e=>e.dataset.l));
   for(const n of names){const blur=['bg','chair','avenger','bandit','bars','blades','cloud'].includes(n);const want=n==='book'?4:(blur?1:2);if(want!==dsf)continue;
    const box=await p.evaluate(n=>{let r;document.querySelectorAll('[data-l]').forEach(g=>{const on=g.dataset.l===n;g.style.display=on?'':'none';if(on)r=g.getBoundingClientRect()});return[r.x,r.y,r.width,r.height]},n);
    let x=Math.max(0,Math.floor(box[0]-30)),y=Math.max(0,Math.floor(box[1]-30)),x1=Math.min(1080,Math.ceil(box[0]+box[2]+30)),y1=Math.min(1920,Math.ceil(box[1]+box[3]+30));
    if(n==='bg'){x=y=0;x1=1080;y1=1920}
    await p.screenshot({path:path.join(out,s+'-'+n+'.png'),omitBackground:n!=='bg',clip:{x,y,width:x1-x,height:y1-y}});
    idx[s].push({n,x,y,w:x1-x,h:y1-y});}
   await p.close()}
  console.log(s,idx[s].map(l=>l.n+':'+[l.x,l.y,l.w,l.h]).join('  '))}
 fs.writeFileSync(f,JSON.stringify(idx));await b.close()})()
