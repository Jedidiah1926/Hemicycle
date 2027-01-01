const {chromium}=require('playwright'), assert=require('node:assert/strict')
const base=process.env.STUDIO_TEST_URL||'http://127.0.0.1:8000'
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium'})
 try {
  const p=await browser.newPage({viewport:{width:1440,height:1000}})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  p.on('dialog',async d=>{errors.push(d.message());await d.dismiss()})
  await p.route('https://fonts.g*/**',r=>r.abort())
  await p.goto(base+'/main.html')
  await p.waitForFunction(()=>!!window.HemiWorldMap)
  await p.evaluate(()=>{
   createNamedSlotFromCurrentState('GIS')
   switchMainTab('world');switchSubTab('world','worldmap')
   HemiUI.confirm=async()=>true
  })
  const png={name:'test.png',mimeType:'image/png',buffer:Buffer.from(await p.evaluate(()=>{
    const canvas=document.createElement('canvas');canvas.width=12;canvas.height=24
    const ctx=canvas.getContext('2d')
    ctx.fillStyle='#000000';ctx.fillRect(0,0,1,24)
    ctx.fillStyle='#ff0033';ctx.fillRect(2,1,3,5);ctx.fillRect(8,6,3,4)
    return canvas.toDataURL().split(',')[1]
  }),'base64')}
  const gis={name:'test.geojson',mimeType:'application/geo+json',buffer:Buffer.from(JSON.stringify({
    type:'Feature',id:'A',properties:{name:'West',state:'One',elevation:50},
    geometry:{type:'Polygon',coordinates:[[[0,0],[4,0],[4,4],[0,4],[0,0]]]}
  }))}
  const file=p.locator('#wmFile')
  await file.setInputFiles(gis)
  await p.waitForSelector('[data-wm-key="gis_A"]')
  assert.equal(await p.evaluate(()=>HemiWorldMap.state.extra.provinceGeography.gis_A.state),'One')
  if(process.env.TEST_EARTH){
   await file.setInputFiles(process.env.TEST_EARTH)
   await p.waitForFunction(()=>document.querySelectorAll('#wmSvg [data-wm-key]').length===177)
  }
  await file.setInputFiles(png)
  const red=p.locator('[data-wm-key="rgb_ff0033"]')
  await red.waitFor()
  assert.equal(await red.getAttribute('fill'),'#ff0033')
  assert.equal((await red.getAttribute('d')).match(/M/g).length,2)
  assert.equal(await p.locator('#wmSvg [data-wm-key]').count(),2)
  await p.evaluate(()=>setAppState(getAppState()))
  assert.equal(await p.locator('[data-wm-key="rgb_000000"]').getAttribute('fill'),'#000000')
  const download=p.waitForEvent('download')
  await p.click('#wmExport')
  const path=await (await download).path()
  await file.setInputFiles(gis)
  await p.waitForSelector('[data-wm-key="gis_A"]')
  await file.setInputFiles(path)
  await red.waitFor()
  await p.goto(base+'/map.html?new=1')
  await p.waitForFunction(()=>window.HemiMapProjects)
  await p.setInputFiles('#geoInput',gis)
  await p.waitForFunction(()=>shapes.length===1 && shapes[0].rawName==='West')
  await p.setInputFiles('#geoInput',png)
  await p.waitForFunction(()=>shapes.length===2 && shapes.some(s=>s.key==='rgb_000000'))
  assert.deepEqual(errors,[])
  console.log('PASS: GIS and RGB imports, disconnected islands, black province, save, export and maker')
 } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
