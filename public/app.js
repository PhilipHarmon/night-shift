'use strict'
const $=s=>document.querySelector(s), say=t=>$('#status').textContent=t
const tracks=new Map(), decks=[], cross=$('#cross')
let db,ctx,out,step=0,limit=80,queue=JSON.parse(localStorage.getItem('set')||'[]'),busy=false
function button(text,fn,parent,cls=''){
 const el=document.createElement('button');el.textContent=text;el.onclick=fn;el.className=cls;parent.append(el);return el
}
function view(name){
 for(const b of document.querySelectorAll('nav button'))b.classList.toggle('on',b.textContent===name)
 const playlists=name==='Playlists'
 if($('#imports'))$('#imports').hidden=!playlists
 if(playlists)window.dispatchEvent(new Event('catalog'))
 const jf=$('#jf')
 if(jf)jf.hidden=name!=='Jellyfin'
 const connecting=name==='Connect My Music'
 if($('#connect'))$('#connect').hidden=!connecting
 $('#list').closest('section').hidden=playlists||connecting||name==='Jellyfin'
 $('#studio').style.display=playlists||connecting||name==='Library'?'none':''
 $('#plan').hidden=name!=='Plan';$('#learn').hidden=name!=='Learn';coach()
}
for(const n of ['Mix','Library','Learn','Plan'])button(n,()=>view(n),$('nav'))
function slider(parent,title,min,max,value,unit,fn){
 const label=document.createElement('label');label.innerHTML='<span>'+title+'</span><input type=range min="'+min+'" max="'+max+'" value="'+value+'"><output></output>';parent.append(label)
 const input=label.querySelector('input');input.step=unit==='%'&&min<0?.01:1
 input.oninput=()=>{label.lastChild.textContent=Number(input.value)+unit;fn(+input.value)}
 input.ondblclick=()=>{input.value=value;input.oninput()};input.oninput();return input
}
function start(){
 if(!ctx){
  ctx=new AudioContext();out=ctx.createGain();out.connect(ctx.destination)
  for(const d of decks){
   let node=ctx.createMediaElementSource(d.audio)
   d.filters=['lowshelf','peaking','highshelf'].map((type,i)=>{
    const f=ctx.createBiquadFilter();f.type=type;f.frequency.value=[250,1100,4500][i];node.connect(f);node=f;return f
   })
   d.gain=ctx.createGain();node.connect(d.gain);d.gain.connect(out)
  }
  mix();applyEQ()
 }
 return ctx.resume()
}
function mix(){
 if(!ctx)return
 out.gain.setTargetAtTime(+master.value/100,ctx.currentTime,.01)
 const angle=(+cross.value+100)*Math.PI/400
 decks.forEach((d,i)=>d.gain.gain.setTargetAtTime((i?Math.sin(angle):Math.cos(angle))*d.volume.value/100,ctx.currentTime,.01))
}
const master=slider($('#master'),'Master',0,100,70,'%',mix)
cross.oninput=mix
function applyEQ(){for(const d of decks)d.filters?.forEach((f,i)=>f.gain.setTargetAtTime(+d.eq[i].value,ctx.currentTime,.02))}
function resetEQ(){for(const d of decks)for(const s of d.eq){s.value=0;s.oninput()}}
const fmt=s=>Number.isFinite(s)?Math.floor(s/60)+':'+String(Math.floor(s%60)).padStart(2,'0'):'0:00'
function createDeck(id,i){
 const el=$('#'+id),q=s=>el.querySelector(s),audio=new Audio()
 el.innerHTML='<div class=row><span class=letter>'+id+'</span><span class=tag>Deck '+id+'</span><b class="push accent bpm">— BPM</b></div><div class="row track"><div class=disc></div><div><h3>No track loaded</h3><div class="muted cut">Choose a song below</div></div></div><canvas width=980 height=160 tabindex=0 aria-label="Seek deck '+id+' with left and right arrows"></canvas><time>0:00 / 0:00</time><div class="row transport"></div><div class=levels></div><div class="row hot"><small>Hot cues</small></div>'
 const d={el,q,id,audio,eq:[],seq:0};decks.push(d)
 const transport=q('.transport')
 const play=button('▶ Play',async()=>{
  if(!d.track)return say('Load a track onto deck '+id+' first.')
  if(!audio.paused)return audio.pause()
  try{await start();await audio.play()}catch{say('Cannot play this file. Try an unprotected MP3 or M4A.')}
 },transport,'play')
 audio.onplay=()=>{el.classList.add('playing');play.textContent='Ⅱ Pause'}
 audio.onpause=()=>{el.classList.remove('playing');play.textContent='▶ Play'}
 audio.onerror=()=>say('Deck '+id+' cannot read this file. Check its format or protection.')
 button('Cue',()=>{
  if(!d.track)return
  unloop(d)
  if(audio.paused){d.track.cue=audio.currentTime;save(d.track);say('Cue saved at '+fmt(audio.currentTime))}
  else{audio.pause();audio.currentTime=d.track.cue||0}
 },transport)
 button('Sync',()=>{
  const other=decks[1-i],ratio=tempo(other)/d.track?.bpm
  if(!Number.isFinite(ratio)||!ratio)return say('Load two tracks with BPM values first.')
  if(Math.abs(ratio-1)>.08001)return say('Tempo difference exceeds ±8%. Try a closer track.')
  d.speed.value=(ratio-1)*100;d.speed.oninput();say('Tempo matched. Use Cue to line up the beats.')
 },transport)
 d.loopBtn=button('4 beats',()=>{
  if(d.loop)return unloop(d)
  if(!d.track?.bpm)return say('Set a BPM first.')
  const end=audio.currentTime+240/d.track.bpm
  if(end>audio.duration)return say('Move earlier in the track for a full loop.')
  d.loop=[audio.currentTime,end];d.loopBtn.classList.add('on')
 },transport)
 d.speed=slider(q('.levels'),'Tempo',-8,8,0,'%',v=>{audio.playbackRate=1+v/100;refresh(d)})
 d.volume=slider(q('.levels'),'Volume',0,100,80,'%',mix)
 for(let k=0;k<3;k++)button(String(k+1),e=>{
  if(!d.track)return
  unloop(d);const cues=d.track.cues??=[]
  if(e.shiftKey)cues[k]=null
  else if(cues[k]!=null)audio.currentTime=cues[k]
  else cues[k]=audio.currentTime
  save(d.track);refresh(d)
 },q('.hot'))
 const lock=button('Key lock',()=>{audio.preservesPitch=!audio.preservesPitch;lock.classList.toggle('on',audio.preservesPitch)},q('.hot'),'push on')
 audio.preservesPitch=true
 const c=q('canvas')
 c.onclick=e=>{if(audio.duration){unloop(d);audio.currentTime=audio.duration*e.offsetX/c.clientWidth}}
 c.onkeydown=e=>{if(audio.duration&&['ArrowLeft','ArrowRight'].includes(e.key)){unloop(d);audio.currentTime+=e.key==='ArrowLeft'?-2:2}}
 for(const name of ['Low','Mid','High'])d.eq.push(slider($('#bands'),id+' '+name,-18,6,0,'',applyEQ))
}
function tempo(d){return d.track?.bpm*d.audio.playbackRate}
function unloop(d){d.loop=null;d.loopBtn.classList.remove('on')}
function refresh(d){
 d.q('.bpm').textContent=(tempo(d)?tempo(d).toFixed(1):'—')+' BPM'
 d.q('.hot').querySelectorAll('button').forEach((b,i)=>{if(i<3)b.classList.toggle('on',d.track?.cues?.[i]!=null)})
}
createDeck('A',0);createDeck('B',1)
function draw(){
 for(const d of decks){
 const a=d.audio,c=d.q('canvas'),g=c.getContext('2d'),pos=a.currentTime/a.duration||0
 if(d.last===pos&&d.wave===d.track?.wave)continue
 d.last=pos;d.wave=d.track?.wave
 d.q('time').textContent=fmt(a.currentTime)+' / '+fmt(a.duration)
 g.clearRect(0,0,980,160)
 for(let j=0;j<245;j++){
 const h=d.wave?Math.max(2,d.wave[j]*74):2
 g.fillStyle=j/245<pos?'#f4f4f4':d.wave?(d.id==='A'?'#ff8965':'#85befd'):'#454650'
 g.fillRect(4*j,80-h,3,h*2)
 }
 g.fillStyle='#fff';g.fillRect(980*pos,0,3,160)
 }
 requestAnimationFrame(draw)
}
draw()
setInterval(()=>{for(const d of decks)if(d.loop&&!d.audio.paused&&d.audio.currentTime>=d.loop[1])d.audio.currentTime=d.loop[0]},15)
async function load(t,i){
 const d=decks[i],seq=++d.seq
 try{
 const f=await source(t)
 if(seq!==d.seq)return
 d.audio.pause();unloop(d);URL.revokeObjectURL(d.url);d.track=t;d.last=-1
 d.audio.src=d.url=URL.createObjectURL(f);d.speed.value=0;d.speed.oninput()
 d.q('h3').textContent=t.title;d.q('.cut').textContent=t.artist||'Local audio'
 if($('#studio').style.display==='none')view('Mix')
 say('Deck '+d.id+' ready · '+t.title)
 if(!t.wave)await analyze(t,f)
 window.dispatchEvent(new Event("deckready"))
 if(t.jelly&&seq===d.seq&&t.failed)say('Could not analyze this track. Check the format or try another song.')
 return seq===d.seq
 }catch(error){if(seq===d.seq)say(t.jelly?error.message:'Could not open this track. Reconnect its folder or add it again.')}
}
function coach(){
 const diff=(tempo(decks[0])/decks[1].track?.bpm-1)*100
 $('#lesson').innerHTML='<div class=tip>'+[
 '1 / 4 · Start with two tracks. Try Practice clicks in the library. Move the crossfader left and press Play on A. Only A should be audible.',
 '2 / 4 · Match tempos. '+(Number.isFinite(diff)?'Set B to '+diff.toFixed(2)+'% if within ±8%, or press Sync on B.':'Load both decks and wait for BPM analysis.'),
 '3 / 4 · Find a downbeat. Pause B, click its waveform at the first beat and press Cue. Start B on beat one of A. Move the fader to center and listen for drift.',
 '4 / 4 · Blend over eight groups of four beats. Ease down A’s Low EQ as B takes over. Finish on the right, pause A and reset EQ.'
 ][step]+'</div>'
}
view('Mix')
// Keep metadata separate from audio so browsing thousands of titles never loads their bytes.
function transaction(store,mode,fn){
 return new Promise((resolve,reject)=>{
 const tx=db.transaction(store,mode),req=fn(tx.objectStore(store))
 tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error)
 })
}
const get=(s,k)=>transaction(s,'readonly',o=>o.get(k))
const put=(s,k,v)=>transaction(s,'readwrite',o=>o.put(v,k))
const save=t=>t.demo||t.jelly?Promise.resolve():put('tracks',t.id,t)
async function source(t){
 if(t.jelly)return t.readAudio()
 if(t.demo)return t.demo
 const ref=await get('files',t.id)
 if(ref.requestPermission && await ref.queryPermission({mode:'read'})!=='granted'){
  if(await ref.requestPermission({mode:'read'})!=='granted')throw Error('Access declined')
 }
 return ref.getFile?ref.getFile():ref
}
const ready=new Promise((resolve,reject)=>{
 const req=indexedDB.open('night-shift',2)
 req.onupgradeneeded=()=>['tracks','files','folders','reports'].forEach(n=>{if(!req.result.objectStoreNames.contains(n))req.result.createObjectStore(n)})
 req.onerror=()=>reject(req.error)
 req.onsuccess=async()=>{
 db=req.result
 for(const t of await transaction('tracks','readonly',o=>o.getAll()))tracks.set(t.id,t)
 $('#rescan').hidden=!(await transaction('folders','readonly',o=>o.count()))
 render();resolve()
 }
})
ready.catch(()=>say('Local storage unavailable. Allow site storage and reload.'))
const reconnect=document.createElement('div')
reconnect.className='row wrap'
$('#studio').before(reconnect)
const wizard=document.createElement('section')
wizard.id='connect'
wizard.hidden=true
wizard.innerHTML=`
<style>
#connect{max-width:960px;margin:15px auto 32px;padding:clamp(16px,3vw,36px)}
#connect h1{letter-spacing:-1px;font-size:clamp(26px,4vw,38px);margin:6px 0}
#connect article{background:#131519;margin:14px 0}
#connect input{flex:1;min-width:150px;font:13px monospace}
#connect summary{font-weight:600;padding:10px 0}
#connect li{margin:7px 0;line-height:1.55;overflow-wrap:anywhere}
#connect ol{padding-left:22px}
#stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;margin:18px 0}
#stats div{background:#23252b;padding:14px;border-radius:10px}
#stats strong{font-size:26px;display:block}
#results{max-height:300px;overflow:auto;overflow-wrap:anywhere}
#connect progress{width:100%;accent-color:var(--lime)}
#sources button{margin:4px 6px 4px 0;overflow-wrap:anywhere;max-width:100%}
#connect[hidden]{display:none}nav{flex-wrap:wrap}
</style>
<div class="row wrap"><span class=tag style="color:var(--lime)">Night Shift / Local library</span><button id=backMix class="tiny push">Back to mixer</button></div>
<h1>Connect My Music</h1>
<p>Find your downloaded iTunes purchases on this Mac. Audio stays on your device.</p>
<article>
<div id=quickDrop style="padding:22px 12px;text-align:center;border:2px dashed #798b58;border-radius:14px;background:#1e241b">
<h2>Drop a music folder here</h2>
<p>Drag a folder from Finder, or select songs and drop them together. Subfolders are included.</p>
<div class="row center wrap"><button id=pickMusic class=primary>Choose folder</button><button id=pickTracks>Choose songs</button><button id=cancelScan hidden>Stop scan</button></div>
<div id=sources></div></div>
<p id=accessNote></p>
<details><summary>Need help finding iTunes on your Mac?</summary>
<p>Start with the classic iTunes folder. If you moved your music, use Music → Settings → Files to find its location.</p>
<div class="row wrap"><input aria-label="Mac music folder path" id=macPath readonly value="~/Music/iTunes/iTunes Media/Music"><button id=copyPath>Copy path</button></div>
<p><button class=tiny id=alternate>Use newer Music location</button> <span id=copyNote role=status></span></p>

<p>Click Choose folder. In the Mac dialog press <b>⌘ ⇧ G</b>, paste with <b>⌘ V</b> and press Return. Select the Music folder and allow read access.</p>
</details>
</article>
<article>
<div class="row wrap"><h2>Compatibility report</h2><button id=openLibrary class="tiny push">Open library →</button></div>
<p id=scanNote role=status>No scan yet. Choose music above to check compatibility.</p>
<progress hidden id=checking></progress><div id=stats></div>
<small>Playable means the browser loaded audio data. Full playback and mixing may still vary. Likely protected includes M4P and subscription packages, based on their format. Other errors are listed separately. Counts cover the last selection only.</small>
<div id=results></div>
</article>
<details open><summary>Missing purchases? Download them from Apple</summary>
<ol><li>Open Music on your Mac and sign in with the Apple Account used for your purchases.</li>
<li>Choose Account → Purchased (or Family Purchases). In the iTunes Store, you can also use Purchased under Quick Links.</li>
<li>Choose Not in My Library if available. Click the cloud download icon beside a song or album. For tracks already in your library, use the download icon there.</li>
<li>Control-click a downloaded track → Show in Finder. Return here and rescan its enclosing music folder.</li></ol>
<p>Only local files can be checked. Subscription downloads and older protected purchases may remain unavailable. <a href="https://support.apple.com/guide/music/download-previous-purchases-musf4e9226b/mac" target="_blank" rel="noopener noreferrer">Apple’s download guide ↗</a></p></details>`
$('#studio').before(wizard)
$('#files').accept+=',.m4p'
function connectMusic(){
 view('Connect My Music')
 window.scrollTo(0,0)
}
button('Connect My Music',connectMusic,$('nav'))
$('#backMix').onclick=()=>view('Mix')
$('#openLibrary').onclick=()=>view('Library')
$('#pickTracks').onclick=()=>$('#files').click()
$('#pickMusic').onclick=choose
$('#accessNote').textContent=window.showDirectoryPicker?
 'This browser remembers folder links. Use Reconnect below if permission expires. Individual files are copied into browser storage.':
 'This browser copies compatible files into local storage. Try one album first. For remembered folder links, use desktop Chrome or Edge over HTTPS.'
const pathBox=$('#macPath'),classic=pathBox.value
$('#alternate').onclick=function(){
 pathBox.value=pathBox.value===classic?'~/Music/Music/Media/Music':classic
 this.textContent=pathBox.value===classic?'Use newer Music location':'Use classic iTunes location'
 $('#copyNote').textContent=''
}
$('#copyPath').onclick=async()=>{
 try{await navigator.clipboard.writeText(pathBox.value);$('#copyNote').textContent='Copied. Now choose the folder.'}
 catch{pathBox.focus();pathBox.select();$('#copyNote').textContent='Press ⌘ C to copy the selected path.'}
}
let scanning=false,stopScan=false
const scanMsg=m=>{$('#scanNote').textContent=m;say(m)}
$('#cancelScan').onclick=()=>{stopScan=true}
const valid=n=>/\.(mp3|wav|ogg|aac|m4a|flac|aiff?|opus|webm|oga|caf|wma|alac|mp4|m4p|movpkg)$/i.test(n)
function protectedFormat(name){return /\.(m4p|movpkg)$/i.test(name)}
function probe(file){
 if(!file.size)return Promise.resolve(false)
 return new Promise(resolve=>{
 const audio=new Audio(),url=URL.createObjectURL(file)
 const timer=setTimeout(()=>finish(false),8000)
 function finish(ok){
 clearTimeout(timer);audio.onloadeddata=audio.onerror=null
 audio.removeAttribute('src');audio.load();URL.revokeObjectURL(url);resolve(ok)
 }
 audio.onloadeddata=()=>finish(true)
 audio.onerror=()=>finish(false)
 audio.preload='auto';audio.src=url
 })
}
async function* scan(dir,path=''){
 for await(const [name,h] of dir.entries()){
 if(stopScan)return
 if(name.startsWith('.'))continue
 if(protectedFormat(name))yield [null,null,path+name]
 else if(h.kind==='directory'){
 try{yield*scan(h,path+name+'/')}catch{yield [null,null,path+name+'/']}
 }else if(valid(name)){
 try{yield [await h.getFile(),h,path+name]}catch{yield [null,null,path+name]}
 }
 }
}
async function showSources(){
 const box=$('#sources');box.replaceChildren();reconnect.replaceChildren()
 const dirs=await transaction('folders','readonly',o=>o.getAll())
 $('#rescan').hidden=!dirs.length
 for(const h of dirs){
 const allowed=await h.queryPermission({mode:'read'}).catch(()=> 'prompt')
 if(allowed!=='granted'&&tracks.size)button('Reconnect '+h.name,async()=>{
  try{
   if(await h.requestPermission({mode:'read'})==='granted'){
    await showSources();view('Library');say('Connected. Choose A or B beside a track.')
   }else say('Access declined. Choose the folder again in Connect My Music.')
  }catch{connectMusic();scanMsg('Select your music folder again.')}
 },reconnect,'primary')
 button((allowed==='granted'?'Rescan · ':'Reconnect · ')+h.name,async()=>{
 try{
 if(await h.requestPermission({mode:'read'})!=='granted')return scanMsg('Access declined. Choose the folder again to reconnect.')
 await ingest(scan(h,h.name+'/'),h.name)
 await showSources()
 }catch{scanMsg('Saved folder unavailable. Choose the folder again.')}
 },box,'tiny')
 }
}
async function choose(){
 if(scanning)return
 if(!window.showDirectoryPicker)return $('#folder').click()
 try{
 const h=await showDirectoryPicker({id:'night-shift-music',mode:'read',startIn:'music'})
 await importFolder(h)
 }catch(e){if(e.name!=='AbortError')scanMsg('Folder unavailable. Try individual files or reconnect in Chrome.')}
}
async function importFolder(h){
 await ready
 const existing=await get('folders',h.name)
 let key=h.name
 if(existing&&!await existing.isSameEntry(h))key=h.name+'-'+Date.now()
 await put('folders',key,h);await showSources()
 await ingest(scan(h,h.name+'/'),h.name)
}
$('#rescan').onclick=connectMusic
function report(r){
 $('#stats').replaceChildren();$('#results').replaceChildren()
 for(const [key,label,color] of [['ok','Playable','var(--lime)'],['protected','Likely protected','var(--a)'],['failed','Unreadable','var(--b)']]){
 const card=document.createElement('div'),number=document.createElement('strong')
 number.textContent=r[key].length;number.style.color=color
 card.append(number,label);$('#stats').append(card)
 if(!r[key].length)continue
 const group=document.createElement('details'),heading=document.createElement('summary')
 heading.textContent=label+' · '+r[key].length;group.append(heading)
 group.ontoggle=()=>{
 if(!group.open||group.querySelector('ol'))return
 const ol=document.createElement('ol')
 for(const path of r[key]){const item=document.createElement('li');item.textContent=path;ol.append(item)}
 group.append(ol)
 }
 $('#results').append(group)
 }
 $('#scanNote').textContent=r.message
}
ready.then(async()=>{
 const last=await get('reports','last')
 if(last)report(last)
 if(!tracks.size&&(!$('#jf')||$('#jf').hidden))connectMusic()
 await showSources()
}).catch(()=>scanMsg('Allow local site storage and reload to save your library.'))
async function ingest(items,name='Selected files'){
 if(scanning)return say('A scan is already running.')
 scanning=true;stopScan=false;connectMusic()
 $('#checking').hidden=$('#cancelScan').hidden=false
 const r={ok:[],protected:[],failed:[],message:''}
 let added=0,existing=0,total=0,problem=''
 report(r);scanMsg('Looking for audio…')
 try{
 await ready
 for await(const [file,ref,path] of items){
 if(stopScan)break
 if(++total%10===0)scanMsg('Checking '+total+' · '+path)
 if(protectedFormat(path)){r.protected.push(path);continue}
 if(!file){r.failed.push(path);continue}
 const id=JSON.stringify([path,file.size,file.lastModified])
 if(!tracks.get(id)?.checked && !await probe(file)){r.failed.push(path);continue}
 r.ok.push(path)
 if(tracks.has(id)){
  existing++
  const prior=tracks.get(id)
  if(ref.kind==='file')await put('files',id,ref)
  if(!prior.checked){prior.checked=true;await save(prior)}
  continue
 }
 const parts=file.name.replace(/\.[^.]+$/,'').split(' - ')
 const t={id,checked:true,title:parts.pop(),artist:parts.join(' - ')||path.split('/').at(-3)||''}
 if(/\.m4a$/i.test(file.name))Object.assign(t,await appleTags(file).catch(()=>({})))
 await put('files',id,ref);await save(t);tracks.set(id,t);added++
 }
 }catch(e){problem=' · '+e.message}
 finally{
 scanning=false;$('#checking').hidden=$('#cancelScan').hidden=true
 r.message=(stopScan||problem?'Partial scan':'Scan complete')+' · '+name+' · '+new Date().toLocaleString()+' · '+added+' added · '+existing+' already in library'+problem
 report(r);say(r.message);render()
 if(r.ok.length&&!problem&&!stopScan&&!wizard.hidden){
  $('#search').value='';$('#sort').value='Title';render();view('Library')
  say(r.message+' · Choose A or B to load a track. See Connect My Music for details.')
 }
 if(db)await put('reports','last',r).catch(()=>scanMsg(r.message+' · Report could not be saved.'))
 }
}
function addFiles(files){
 const items=[],packages=new Set()
 for(const f of files){
 const path=f.webkitRelativePath||f.name
 const pkg=path.match(/^.*?\.movpkg(?=\/|$)/i)?.[0]
 if(pkg)packages.add(pkg)
 else if(valid(f.name)||f.type.startsWith('audio/'))items.push([f,f,path])
 }
 for(const path of packages)items.push([null,null,path])
 return ingest(items)
}
for(const el of [$('#files'),$('#folder')])el.onchange=()=>{addFiles(el.files);el.value=''}
window.ondragover=e=>e.preventDefault()
async function* walkEntry(entry,prefix=''){
 if(stopScan)return
 const path=prefix+entry.name
 if(protectedFormat(path)){yield [null,null,path];return}
 if(entry.isFile){
  if(valid(path)){
   const file=await new Promise(resolve=>entry.file(resolve,()=>resolve(null)))
   yield [file,file,path]
  }
 }else if(entry.isDirectory){
  const reader=entry.createReader()
  while(!stopScan){
   const batch=await new Promise((resolve,reject)=>reader.readEntries(resolve,reject))
   if(!batch.length)break
   for(const child of batch)yield*walkEntry(child,path+'/')
  }
 }
}
window.ondrop=async e=>{
 e.preventDefault()
 if(scanning)return say('Finish the current scan first.')
 const items=Array.from(e.dataTransfer.items).filter(x=>x.kind==='file')
 const entries=items.map(x=>x.webkitGetAsEntry?.()).filter(Boolean)
 const files=Array.from(e.dataTransfer.files)
 const handles=await Promise.all(items.map(x=>x.getAsFileSystemHandle?.().catch(()=>null)))
 try{
 if(handles.length===1&&handles[0]?.kind==='directory')return await importFolder(handles[0])
 if(entries.some(x=>x.isDirectory)){
  if(!confirm('This selection will copy playable files into browser storage. For remembered folder access in Chrome, drop one folder at a time. Continue?'))return
  return await ingest((async function*(){for(const entry of entries)yield*walkEntry(entry)})(),'Dropped folders')
 }
 if(files.length)return await addFiles(files)
 say('Drop downloaded audio files or a folder from Finder.')
 }catch{connectMusic();scanMsg('Could not read this drop. Try Choose folder.')}
}
async function remove(t){
 if(!confirm('Forget '+t.title+' from this browser and set? The original stays on disk.'))return
 tracks.delete(t.id);queue=queue.filter(k=>k!==t.id)
 for(const d of decks)if(d.track===t){d.audio.pause();d.audio.removeAttribute('src');d.audio.load();URL.revokeObjectURL(d.url);d.track=null;d.q('h3').textContent='No track loaded';d.q('.cut').textContent='Choose a song below';refresh(d)}
 for(const s of ['tracks','files'])await transaction(s,'readwrite',o=>o.delete(t.id))
 saveSet()
}
async function clearLibrary(){
 if(!confirm('Forget all local tracks, cues, folder links, playlists, sessions and set data? Original files are untouched.'))return
 db.close();Object.keys(localStorage).filter(k=>k.startsWith('import:')).forEach(k=>localStorage.removeItem(k));localStorage.removeItem('set');const r=indexedDB.deleteDatabase('night-shift');r.onsuccess=()=>location.reload();r.onblocked=()=>say('Close other Night Shift tabs and reload.')
}
function row(t,parent,i){
 const el=document.createElement('div');el.className='song row'
 if(i==null)button(t.star?'★':'☆',()=>{t.star=!t.star;save(t);render()},el).title='Favorite'
 else button('↑',()=>{if(i){[queue[i-1],queue[i]]=[queue[i],queue[i-1]];saveSet()}},el)
 const title=document.createElement('div');title.className='title cut';title.textContent=t.title;title.title=t.title
 const sub=document.createElement('div');sub.className='muted cut';sub.textContent=[t.artist,t.album,t.key,t.duration?fmt(t.duration):'',t.failed?'Unavailable':''].filter(Boolean).join(' · ')
 title.append(sub);el.append(title)
 button((t.bpm||'—')+' BPM',()=>{const b=Number(prompt('Set tempo in beats per minute',t.bpm||''));if(b>=30&&b<=300){t.bpm=b;t.manual=true;save(t);decks.forEach(refresh);render()}},el,'tiny')
 for(let j=0;j<2;j++)button(j?'B':'A',()=>load(t,j),el).style.color=j?'var(--b)':'var(--a)'
 if(i==null)button('+ Set',()=>{queue.push(t.id);saveSet();say('Added to Plan · '+queue.length+' tracks')},el)
 button('×',()=>i==null?remove(t):(queue.splice(i,1),saveSet()),el).title='Remove'
 parent.append(el)
}
function render(){
 const list=$('#list'),q=$('#search').value.toLowerCase(),sort=$('#sort').value
 list.replaceChildren()
 const items=[...tracks.values()].filter(t=>(sort!=='Favorites'||t.star)&&([t.title,t.artist,t.album,t.genre].join(' ')).toLowerCase().includes(q))
 items.sort((a,b)=>sort==='BPM'?(a.bpm||999)-(b.bpm||999):sort==='Key'?(a.key||'~').localeCompare(b.key||'~'):a.title.localeCompare(b.title))
 $('#count').textContent=items.length+' / '+tracks.size+' tracks'
 items.slice(0,limit).forEach(t=>row(t,list))
 $('#more').hidden=items.length<=limit
 if(!items.length)list.innerHTML='<div class=empty>'+(tracks.size?'No matches':'<b>Drop your music here</b><p>MP3, M4A, WAV and more · Your music stays on this device</p><button onclick="connectMusic()">Connect My Music</button>')+'</div>'
 $('#setlist').replaceChildren()
 queue.forEach((id,i)=>{if(tracks.has(id))row(tracks.get(id),$('#setlist'),i)})
 coach()
}
$('#more').onclick=()=>{limit+=80;render()}
$('#search').oninput=$('#sort').onchange=()=>{limit=80;render()}
function saveSet(){localStorage.setItem('set',JSON.stringify(queue.filter(k=>!tracks.get(k)?.demo)));render()}
function suggest(){
 const last=tracks.get(queue.at(-1)),score=t=>Math.abs(t.bpm-(last?.bpm||120))+(last?.key&&t.key!==last.key?3:0)
 const t=[...tracks.values()].filter(t=>t.bpm&&!queue.includes(t.id)).sort((a,b)=>score(a)-score(b))[0]
 if(!t)return say('Analyze more tracks to get a suggestion.')
 queue.push(t.id);saveSet()
}
function exportSet(){
 const a=document.createElement('a');a.download='Night-Shift-set.txt'
 a.href=URL.createObjectURL(new Blob([queue.map(k=>tracks.get(k)).filter(Boolean).map(t=>[t.artist,t.title,t.bpm,t.key].join(' · ')).join('\n')]))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
// Approximate tempo from onset autocorrelation, and key from a sampled chromagram.
function measure(buf,t){
 const x=buf.getChannelData(0),sr=buf.sampleRate
 t.duration=buf.duration
 t.wave=Array.from({length:245},(_,i)=>{
 let peak=0
 for(let k=Math.floor(i*x.length/245);k<(i+1)*x.length/245;k+=8)peak=Math.max(peak,Math.abs(x[k]||0))
 return Math.sqrt(peak)
 })
 const onset=[],hop=Math.round(sr/200)
 let prev=0
 for(let k=0;k<Math.min(x.length-hop,sr*100);k+=hop){
 let v=0;for(let j=0;j<hop;j+=3)v+=Math.abs(x[k+j])
 onset.push(Math.max(0,v-prev));prev=v
 }
 let best=0
 if(!t.manual)for(let lag=67;lag<=150;lag++){
 let sum=0;for(let k=lag;k<onset.length;k++)sum+=onset[k]*onset[k-lag]
 if(sum>best){best=sum;t.bpm=Math.round(12000/lag)}
 }
 if(t.demo)return
 const notes=Array(12).fill(0)
 for(let midi=36;midi<84;midi++){
 const coeff=2*Math.cos(2*Math.PI*440*2**((midi-69)/12)/sr)
 for(let w=1;w<=16;w++){
 const k=Math.floor((x.length-4096)*w/17)
 let a=0,b=0
 for(let j=0;j<4096;j++){let p=(x[k+j]||0)+coeff*a-b;b=a;a=p}
 notes[midi%12]+=Math.sqrt(Math.max(0,a*a+b*b-coeff*a*b))
 }
 }
 best=0
 for(let r=0;r<12;r++)for(const third of [3,4]){
 const score=notes[r]+.8*notes[(r+third)%12]+.9*notes[(r+7)%12]
 if(score>best){best=score;t.key='≈ '+'C C# D D# E F F# G G# A A# B'.split(' ')[r]+(third===3?'m':'')}
 }
}
async function analyze(t,file){
 try{
 const decoder=new OfflineAudioContext(1,1,22050)
 const buf=await decoder.decodeAudioData(await (file||await source(t)).arrayBuffer())
 measure(buf,t);t.failed=false
 }catch{t.failed=true}
 if(tracks.get(t.id)===t)await save(t)
 decks.forEach(refresh);render()
}
$('#analyze').onclick=async function(){
 if(busy){busy=false;this.disabled=true;return}
 busy=true;this.textContent='Stop analysis'
 try{
 const todo=[...tracks.values()].filter(t=>!t.wave)
 let n=0
 for(const t of todo){if(!busy)break;say('Analyzing '+(++n)+' / '+todo.length+' · '+t.title);await analyze(t)}
 say('Analysis '+(busy?'finished':'stopped')+' · '+todo.filter(t=>t.failed).length+' unreadable. Click any BPM to correct it.')
 }finally{busy=false;this.disabled=false;this.textContent='Analyze library'}
}
// Non-musical calibration clicks at two rates, generated locally.
function practice(autofill=true){
 for(const [i,bpm] of [120,125].entries()){
 const sr=22050,n=sr*48,bytes=new ArrayBuffer(44+n*2),v=new DataView(bytes)
 for(const [k,s] of [[0,'RIFF'],[8,'WAVEfmt '],[36,'data']])for(let j=0;j<s.length;j++)v.setUint8(k+j,s.charCodeAt(j))
 for(const [k,z] of [[4,n*2+36],[16,16],[24,sr],[28,sr*2],[40,n*2]])v.setUint32(k,z,true)
 for(const [k,z] of [[20,1],[22,1],[32,2],[34,16]])v.setUint16(k,z,true)
 for(let j=0;j<n;j++){const p=j%Math.round(sr*60/bpm);if(p<1000)v.setInt16(44+2*j,18000*Math.exp(-p/180)*Math.sin((i?.34:.18)*p),true)}
 const id='click'+i,t={id,title:'Practice · '+bpm,artist:'Calibration clicks',bpm,manual:true,demo:new Blob([bytes],{type:'audio/wav'})}
 tracks.set(id,t);if(autofill)load(t,i)
 }
 render()
}
// Read iTunes MP4 tags without loading the media payload into memory.
async function appleTags(file){
 const result={},fields={'©nam':'title','©ART':'artist','©alb':'album','©gen':'genre',aART:'albumArtist',tmpo:'bpm'}
 const read=async(a,b)=>new DataView(await file.slice(a,b).arrayBuffer())
 const kind=(v,i)=>String.fromCharCode(...new Uint8Array(v.buffer,i,4))
 async function walk(lo,hi,level){
  for(let p=lo;p+8<=hi;){
   const v=await read(p,p+16),size=v.getUint32(0),name=kind(v,4)
   if(size<8||p+size>hi)break
   if(name===['moov','udta','meta','ilst'][level])await walk(p+8+(name==='meta'?4:0),p+size,level+1)
   if(level===4&&Object.hasOwn(fields,name)&&size>24&&size<65536){
    const data=await read(p+8,p+size)
    if(kind(data,4)==='data'){
     const val=name==='tmpo'&&size>=26?data.getUint16(16):new TextDecoder().decode(data.buffer.slice(16))
     if(val&&(name!=='tmpo'||Number.isFinite(val)))result[fields[name]]=val
    }
   }
   p+=size
  }
 }
 await walk(0,file.size,0)
 if(!result.artist&&result.albumArtist)result.artist=result.albumArtist
 if(result.bpm)result.manual=true
 return result
}



