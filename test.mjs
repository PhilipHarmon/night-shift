import fs from 'node:fs'
import assert from 'node:assert/strict'
const js=fs.readFileSync('public/app.js','utf8')
const measure=Function('return '+js.slice(js.indexOf('function measure'),js.indexOf('async function analyze')))()
const tags=Function('return '+js.slice(js.indexOf('async function appleTags')))()
for(const bpm of [100,120,125,150]){
 const sampleRate=22050,x=new Float32Array(sampleRate*12),t={}
 for(let i=0;i<x.length;i+=Math.round(sampleRate*60/bpm))x.fill(1,i,i+100)
 measure({duration:12,sampleRate,getChannelData:()=>x},t)
 assert.equal(t.bpm,bpm);assert.equal(t.wave.length,245)
}
function atom(name,...items){
 const header=Buffer.alloc(8);header.write(name,4,'latin1')
 const a=Buffer.concat([header,...items]);a.writeUInt32BE(a.length);return a
}
const track=atom('moov',atom('udta',atom('meta',Buffer.alloc(4),atom('ilst',
 atom('©nam',atom('data',Buffer.alloc(8),Buffer.from('Test title'))),
 atom('©ART',atom('data',Buffer.alloc(8),Buffer.from('Test artist')))))))
assert.deepEqual(await tags(new Blob([track])),{title:'Test title',artist:'Test artist'})
assert.deepEqual(await tags(new Blob([Buffer.alloc(64)])),{})
if(process.argv[2])console.log(await tags(new Blob([fs.readFileSync(process.argv[2])])))
console.log('Tempo, waveform and MP4 metadata checks passed')

for (const file of ['public/app.js','public/studio.js','public/jellyfin.js'])new Function(fs.readFileSync(file,'utf8'))
new Function(fs.readFileSync('public/spotify.html','utf8').split('<script>')[1].split('</script>')[0])
