'use strict';
(()=>{
const panel=document.createElement('section')
panel.id='imports'
panel.hidden=true
panel.innerHTML=`
<style>
header,nav{flex-wrap:wrap}header{height:auto;padding-block:14px}
#imports,#workshop{line-height:1.5}
#imports [hidden]{display:none}
#matches .song{flex:1;min-width:155px;overflow-wrap:anywhere}
#matches .row,#sessions .row{padding:12px 0;border-bottom:1px solid #34353a;flex-wrap:wrap}
#imports select,#workshop input{max-width:100%;min-width:0}
#summary,#goal{color:var(--lime);font-weight:600}
#workshop{border-top:1px solid #393b41;margin-top:18px;padding-top:14px}
#workshop input{flex:1;background:#111216;color:white;border:1px solid #494a51;padding:10px;border-radius:8px}
#matches small{display:block}
#matches .missing{color:var(--a)}
#matches .found{color:var(--lime)}
</style>
<div class=tag>Night Shift / Music sources</div>
<h2>Playlists</h2>
<div class="row wrap"><button class=primary id=spotifyImport>Spotify ↗</button><button id=appleImport>Import Apple XML</button>
<input type=file hidden id=plist accept=".xml,.plist"><button id=folders>Connect folder</button><button id=server>Jellyfin</button></div>
<p>In Spotify choose Import track list on your own playlist. On Mac, select a playlist in Music → File → Library → Export Playlist → XML.</p>
<p class=muted>Only track details are imported. Connect Jellyfin or add your audio files to load the decks. Lists stay in this browser.</p>
<p id=inventory></p><div id=report hidden>
<div class="row wrap"><select aria-label="Saved playlists" id=lists></select>
<select aria-label="Filter matches" id=filter><option>All</option><option>Matched</option><option>Missing</option><option>Review</option></select>
<button id=missing>Export unresolved</button><button id=forget>Forget playlist</button></div>
<p id=summary></p><div id=matches></div><button id=nextRows>Show more</button></div>`
$('#studio').before(panel)
button('Playlists',()=>view('Playlists'),$('nav'))
$('#folders').onclick=()=>view('Connect My Music')
$('#server').onclick=()=>view('Jellyfin')
$('#spotifyImport').onclick=()=>window.open('/spotify.html','_blank','noopener')
$('#appleImport').onclick=()=>$('#plist').click()
const catalog=()=>[...tracks.values(),...window.jellyTracks()]
const norm=s=>String(s||'').normalize('NFKD').toLowerCase().replace(/\p{M}/gu,'').replace(/[^\p{L}\p{N}]+/gu,' ').trim()
function parseApple(xml){
 const doc=new DOMParser().parseFromString(xml,'application/xml')
 if(doc.querySelector('parsererror'))throw Error('Invalid XML. Export your playlist again.')
 function read(node){
  if(!node)return null
  const kids=Array.from(node.children)
  if(node.localName==='array')return kids.map(read)
  if(node.localName!=='dict')return node.textContent
  const out=Object.create(null)
  for(let i=0;i<kids.length;i+=2)out[kids[i].textContent]=read(kids[i+1])
  return out
 }
 const root=read(doc.querySelector('plist > dict')), source=root?.Tracks
 const lists=[]
 for(const p of root?.Playlists||[]){
  if(!Array.isArray(p['Playlist Items']))continue
  const songs=p['Playlist Items'].map(entry=>{
   const t=source?.[entry['Track ID']]
   return {title:t?.Name||'Unavailable track',artist:t?.Artist||'',album:t?.Album||''}
  })
  if(songs.length)lists.push({name:p.Name||'Apple Music',songs})
 }
 if(!lists.length)throw Error('No playlist items found. Choose File → Library → Export Playlist → XML.')
 return lists
}
$('#plist').onchange=async e=>{
 const file=e.target.files[0];if(!file)return
 e.target.value=''
 try{
  const lists=parseApple(await file.text())
  for(const list of lists){
   selected='import:apple-'+crypto.randomUUID()
   localStorage.setItem(selected,JSON.stringify(list))
  }
  say('Imported '+lists.length+' playlists.')
 }catch(err){say(err.message)}
 update()
}
let selected='',limitRows=60,rows=[]
const picker=$('#lists')
function update(){

 const local=[...tracks.values()].filter(t=>!t.demo), server=window.jellyTracks()
 $('#inventory').textContent=local.length+' local tracks  ·  '+server.length+' Jellyfin tracks'
 const keys=Object.keys(localStorage).filter(k=>k.startsWith('import:'))
 picker.replaceChildren()
 const lists=new Map()
 for(const k of keys){
  try{
   const list=JSON.parse(localStorage.getItem(k))
   if(!Array.isArray(list.songs))continue
   lists.set(k,list)
   picker.add(new Option((k.startsWith('import:apple-')?'Apple · ':'Spotify · ')+list.name,k))
  }catch{}
 }
 $('#report').hidden=!lists.size
 if(!lists.size){rows=[];$('#matches').replaceChildren();return}
 if(!lists.has(selected))selected=picker.value
 picker.value=selected
 const index=new Map()
 for(const t of [...local,...server]){
  const key=norm(t.title)
  if(!index.has(key))index.set(key,[])
  index.get(key).push(t)
 }
 const seen=new Set(), overrides=lists.get(selected).versions||{}
 rows=lists.get(selected).songs.map((s,i)=>{
  const key=norm(s.title), artist=norm(s.artist), id=JSON.stringify([key,artist])
  const duplicate=seen.has(id);seen.add(id)
  const candidates=index.get(key)||[]
  const exact=candidates.filter(t=>artist&&artist===norm(t.artist))
  const album=exact.filter(t=>s.album&&norm(s.album)===norm(t.album))
  const best=album.length?album:exact
  const hit=candidates.find(t=>t.id===overrides[i])||(best.length===1?best[0]:null)
  return {s,i,duplicate,hit,choices:best.length?best:candidates,state:hit?'Matched':candidates.length?'Review':'Missing'}
 })
 paint()
}
function paint(){
 const box=$('#matches');box.replaceChildren()
 const count=state=>rows.filter(r=>r.state===state).length
 $('#summary').textContent=rows.length+(rows.length===1?' song · ':' songs · ')+count('Matched')+' matched · '+count('Review')+' to review · '+count('Missing')+' missing · '+rows.filter(r=>r.duplicate).length+(rows.filter(r=>r.duplicate).length===1?' repeat':' repeats')
 const visible=rows.filter(r=>$('#filter').value==='All'||r.state===$('#filter').value)
 $('#nextRows').hidden=visible.length<=limitRows
 for(const r of visible.slice(0,limitRows)){
  const line=document.createElement('div');line.className='row'
  const info=document.createElement('div');info.className='song'
  info.textContent=(r.i+1)+'. '+r.s.title+(r.duplicate?' · repeat':'')
  const sub=document.createElement('small');sub.textContent=[r.s.artist,r.s.album].filter(Boolean).join(' · ')
  info.append(sub);line.append(info);box.append(line)
  const tag=document.createElement('span');tag.className=r.hit?'found':'missing'
  tag.textContent=r.hit?(r.hit.jelly?'Jellyfin':'Local'):r.state;line.append(tag)
  if(!r.hit&&r.choices.length){
   const pick=document.createElement('select');pick.ariaLabel='Choose version of '+r.s.title
   pick.add(new Option('Choose version',''))
   r.choices.forEach((t,i)=>pick.add(new Option([t.artist,t.album,t.jelly?'Jellyfin':'Local'].join(' · '),i)))
   pick.onchange=()=>{if(pick.value!==''){r.hit=r.choices[pick.value];r.state='Matched'
    try{
     const data=JSON.parse(localStorage.getItem(selected))
     data.versions??={}
     data.versions[r.i]=r.hit.id
     localStorage.setItem(selected,JSON.stringify(data))
    }catch{say('Version selected for this view only.')}
    paint()}}
   line.append(pick)
  }
  if(r.hit)for(const i of [0,1])button('Deck '+'AB'[i],()=>load(r.hit,i),line)
 }
}
picker.onchange=()=>{selected=picker.value;limitRows=60;update()}
$('#filter').onchange=()=>{limitRows=60;paint()}
$('#nextRows').onclick=()=>{limitRows+=60;paint()}
$('#forget').onclick=()=>{if(confirm('Remove this imported list from this browser?')){localStorage.removeItem(selected);update()}}
$('#missing').onclick=()=>{
 const a=document.createElement('a');a.download='Night-Shift-unresolved.txt'
 a.href=URL.createObjectURL(new Blob([rows.filter(r=>!r.hit).map(r=>[r.state,r.s.artist,r.s.title,r.s.album].join(' · ')).join('\n')]))
 a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
window.addEventListener('storage',e=>{if(e.key?.startsWith('import:')){if(e.newValue)selected=e.key;update()}})
window.addEventListener('catalog',()=>{update();$('#recs').replaceChildren()})
ready.then(update)
const workshop=document.createElement('div')
workshop.id='workshop'
workshop.innerHTML=`
<div class="row wrap"><button id=drill>Start with practice clicks</button><span id=goal role=status></span></div>
<h3>Find a transition from A</h3>
<p>Load A and analyze your library. Suggestions use estimated keys and tempos within the deck’s ±8% range.</p>
<div class="row wrap"><button id=pairs>Find matches</button><button id=scanList>Analyze matched playlist</button></div>
<p id=progress></p><div id=recs></div>
<h3>Practice journal</h3>
<p>Save a paused checkpoint with track positions, tempo, EQ, crossfader, lesson and set. Reconnect music sources before restoring.</p>
<div class="row wrap"><input id=note placeholder="Session name or notes" aria-label="Session name or notes" maxlength=180><button class=primary id=snapshot>Save session</button></div>
<div id=sessions></div>`
$('#learn').append(workshop)
$('#drill').onclick=()=>{step=0;practice();cross.value=-100;mix();coach()}
setInterval(()=>{
 if($('#learn').hidden)return
 const [a,b]=decks,delta=Math.abs(tempo(a)-tempo(b))
 $('#goal').textContent=[
  a.track&&b.track&&!a.audio.paused&&+cross.value<-90?'A is isolated · Next lesson':'Play A with the fader fully left',
  delta<.2?'Tempos aligned · Next lesson':Number.isFinite(delta)?delta.toFixed(1)+' BPM apart':'Waiting for both tempos',
  !a.audio.paused&&!b.audio.paused&&Math.abs(+cross.value)<10?'Both audible? Listen for drifting beats.':'Play both and center the fader',
  a.audio.paused&&!b.audio.paused&&+cross.value>90?'Transition complete · Save your session':'Fade to B and pause A'
 ][step]
},450)
function harmonic(key){
 const m=/([A-G]#?)(m?)$/.exec(key||'')
 if(!m)return null
 const note='C C# D D# E F F# G G# A A# B'.split(' ').indexOf(m[1])
 return ((note+(m[2]?3:0))*7)%12
}
function recommend(){
 const a=decks[0],target=tempo(a),root=harmonic(a.track?.key),box=$('#recs')
 box.replaceChildren()
 if(!target){box.textContent='Load a track with a BPM on A first.';return}
 const options=[]
 for(const t of catalog()){
  const shift=(target/t.bpm-1)*100
  if(!Number.isFinite(shift)||Math.abs(shift)>8||t.id===a.track.id)continue
  const key=harmonic(t.key),distance=key==null||root==null?null:Math.abs(key-root)
  const rank=distance===0?0:distance===1||distance===11?1:distance==null?2:3
  options.push({t,shift,rank,score:rank*3+Math.abs(shift)})
 }
 for(const {t,shift,rank} of options.sort((a,b)=>a.score-b.score).slice(0,5)){
  const line=document.createElement('p')
  line.textContent=[t.artist,t.title,t.bpm+' BPM',t.key||'—',['Same or relative key','Neighboring key','Key unknown','Tempo fit'][rank],shift.toFixed(2)+'% '].join(' · ')
  button('Load B',()=>load(t,1),line);box.append(line)
 }
 if(!options.length)box.textContent='No analyzed tracks within range. Analyze a playlist or the library.'
}
$('#pairs').onclick=recommend
window.addEventListener('deckready',()=>{if(!$('#learn').hidden)recommend()})
let scanning=false
$('#scanList').onclick=async function(){
 if(scanning){scanning=false;this.disabled=true;return}
 update()
 const todo=[...new Set(rows.map(r=>r.hit).filter(Boolean))]
 const msg=$('#progress')
 if(!todo.length){msg.textContent='Open Playlists and select a list with matched songs first.';return}
 scanning=true;this.textContent='Stop after this track'
 try{
  let n=0
  for(const t of todo){
   if(!scanning)break
   msg.textContent='Analyzing '+(++n)+' / '+todo.length+' · '+t.title
   if(!t.wave)await analyze(t)
  }
  msg.textContent=n+' checked · '+todo.slice(0,n).filter(t=>t.failed).length+' unreadable'
  recommend()
 }finally{scanning=false;this.disabled=false;this.textContent='Analyze matched playlist'}
}
let journal=[]
const persist=async next=>{
 await put('reports','practice',next)
 journal=next
 historyList()
}
function historyList(){
 const box=$('#sessions');box.replaceChildren()
 for(const entry of journal){
  const line=document.createElement('div');line.className='row'
  line.textContent=new Date(entry.time).toLocaleString()+' · '+entry.note+' · Lesson '+(entry.step+1)+' · '+entry.slots.map(s=>s?.title||'Empty').join(' → ')
  button('Restore',()=>restore(entry),line)
  button('Delete',async()=>{if(confirm('Delete this checkpoint?'))await persist(journal.filter(e=>e!==entry))},line)
  box.append(line)
 }
}
ready.then(async()=>{journal=await get('reports','practice')||[];historyList()})
$('#snapshot').onclick=async()=>{
 try{
  await ready
  const slots=decks.map(d=>d.track?{id:d.track.id,title:d.track.title,position:d.audio.currentTime,speed:d.speed.value,volume:d.volume.value,eq:d.eq.map(s=>s.value)}:null)
  await persist([{time:Date.now(),note:$('#note').value.trim()||'Practice',step,slots,fader:cross.value,set:queue.slice()},...journal])
  $('#note').value='';say('Session saved on this device.')
 }catch{say('Unable to save. Check browser storage.')}
}
async function restore(entry){
 if(entry.slots.some(s=>s?.id==='click0'||s?.id==='click1')||entry.set.some(id=>/^click[01]$/.test(id)))practice(false)
 const all=new Map(catalog().map(t=>[t.id,t]))
 const missing=entry.slots.find(s=>s&&!all.has(s.id))
 if(missing)return say('Reconnect or import '+missing.title+' before restoring.')
 decks.forEach(d=>d.audio.pause())
 for(const [i,s] of entry.slots.entries()){
  const d=decks[i]
  if(!s){
   ++d.seq;unloop(d);d.audio.removeAttribute('src');d.audio.load();URL.revokeObjectURL(d.url);d.track=null;d.last=-1
   d.q('h3').textContent='No track loaded';d.q('.cut').textContent='Choose a song below';refresh(d);continue
  }
  const expected=d.seq+1
  if(!await load(all.get(s.id),i)||expected!==d.seq)return
  d.audio.currentTime=s.position
  ;[d.speed,d.volume,...d.eq].forEach((input,k)=>{input.value=[s.speed,s.volume,...s.eq][k];input.oninput()})
 }
 step=entry.step;cross.value=entry.fader;mix();queue=entry.set.filter(id=>all.has(id));saveSet();view('Learn');recommend()
 say('Checkpoint restored · '+(entry.set.length-queue.length)+' set tracks unavailable')
}
})()
