// node render.cjs                 -> video/out/paradise-to-quixote-cartoon.mp4 (4 workers)
// node render.cjs --stills 1,5,9  -> a contact sheet of those seconds in video/out/film-sheet.png
const {chromium}=require('playwright');const fs=require('fs'),path=require('path'),http=require('http');const {spawn,execFileSync}=require('child_process');
const root=path.join(__dirname,'../..'),outd=path.join(root,'out'),FPS=30;const arg=k=>{const i=process.argv.indexOf('--'+k);return i>0?process.argv[i+1]:null};
const srv=http.createServer((q,r)=>{const f=path.join(root,decodeURIComponent(q.url.split('?')[0]));if(!f.startsWith(root)||!fs.existsSync(f)){r.writeHead(404);return r.end()}r.writeHead(200,{'content-type':f.endsWith('.html')?'text/html':f.endsWith('.js')?'text/javascript':'application/octet-stream'});fs.createReadStream(f).pipe(r)}).listen(0);
const open=async b=>{const p=await b.newPage({viewport:{width:1080,height:1920}});p.on('pageerror',e=>console.log('ERR',e.stack));await p.goto(`http://localhost:${srv.address().port}/cartoon/ink/film.html`);await p.evaluate(()=>window.ready);return p};
const grab=async(p,t)=>Buffer.from(await p.evaluate(t=>{window.seek(t);return document.getElementById('c').toDataURL('image/jpeg',.97).slice(23)},t),'base64');
(async()=>{const b=await chromium.launch();
 if(arg('stills')){const p=await open(b),d=fs.mkdtempSync(path.join(require('os').tmpdir(),'st')),ts=arg('stills').split(',').map(Number);for(let i=0;i<ts.length;i++)fs.writeFileSync(path.join(d,String(i).padStart(3,'0')+'.jpg'),await grab(p,ts[i]));
  const col=+(arg('cols')||6);execFileSync('ffmpeg',['-v','error','-y','-i',path.join(d,'%03d.jpg'),'-vf',`scale=${arg('w')||330}:-1,tile=${col}x${Math.ceil(ts.length/col)}`,'-frames:v','1',arg('out')||path.join(outd,'film-sheet.png')])}
 else{const n0=await open(b),DUR=await n0.evaluate(()=>window.DUR),N=Math.round(DUR*FPS);const ff=spawn('ffmpeg',['-y','-v','error','-f','image2pipe','-framerate',String(FPS),'-c:v','mjpeg','-i','-','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-c:v','libx264','-crf','17','-preset','slow','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',path.join(outd,'paradise-to-quixote-cartoon.mp4')],{stdio:['pipe','inherit','inherit']});
  const done=new Promise(r=>ff.on('close',r)),P=[n0,await open(b),await open(b),await open(b)],buf={};let next=0,w=0;
  await Promise.all(P.map(async p=>{while(next<N){const f=next++;buf[f]=await grab(p,f/FPS);while(buf[w]){const ok=ff.stdin.write(buf[w]);delete buf[w];w++;if(w%150===0)console.log(w+'/'+N);if(!ok)await new Promise(r=>ff.stdin.once('drain',r))}}}));
  while(buf[w]){ff.stdin.write(buf[w]);delete buf[w];w++}ff.stdin.end();console.log('frames',w,'exit',await done)}
 await b.close();srv.close()})()
