const {chromium}=require('playwright'), assert=require('node:assert/strict')
const base=process.env.STUDIO_TEST_URL||'http://127.0.0.1:8000'
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/opt/pw-browsers/chromium',headless:true})
 try {
  for(const lang of ['kr','en']){
   const p=await b.newPage(), errors=[]
   p.on('pageerror',e=>errors.push(e.message))
   p.setDefaultTimeout(12000)
   await p.route('https://**',r=>r.abort())
   await p.addInitScript(l=>{localStorage.setItem('hemiLang',l);localStorage.setItem('hemiMenuMode','full')},lang)
   await p.goto(base+'/index.html')
   await p.evaluate(()=>{window.HemiFoundingAssembly=[{seat:82,name:'<b>Test</b>',publish:true},{seat:5,name:'가람',publish:true},{seat:5,name:'Duplicate',publish:true},{seat:7,name:'Private'}];return HemiCredits.open()})
   const names=p.locator('#foundingAssembly bdi:visible')
   assert.deepEqual(await names.allTextContents(),['가람','<b>Test</b>'])
   const input=p.locator('#foundingAssembly input')
   await input.fill('82')
   assert.equal(await p.locator("#foundingAssembly circle:not(.seat-muted)").getAttribute("data-seat"),"82")
   assert.deepEqual(await names.allTextContents(),['<b>Test</b>'])
   await input.fill('가람')
   assert.deepEqual(await names.allTextContents(),['가람'])
   await input.press('Escape')
   await p.evaluate(()=>HemiCredits.open())
   assert.equal(await names.count(),2)
   await p.evaluate(()=>sessionStorage.setItem('hemiBootPresetId','builtin:tutorial'))
   await p.goto(base+'/main.html')
   await p.waitForFunction(()=>!!activeSlotId&&!document.querySelector('#hemiLoad'))
   const audit=await p.evaluate(()=>{
    const lessons=HemiTutorial.catalog()
    const pages=[...document.querySelectorAll('.help-page')]
    return [lessons.length,pages.length,pages.flatMap(x=>[...x.querySelectorAll('.help-card-title')]).filter(e=>!e.textContent.trim()||/^(subTab|elecSubTab)/.test(e.textContent)).map(e=>e.textContent),JSON.stringify(lessons).match(/tut\.\w+\./g)]
   })
   console.log(lang,audit)
   assert.deepEqual(audit.slice(2),[[],null])
   for(const [group,tab] of [['world','Geography'],['world','Cartography'],['world','Foreign'],['nation','Era'],['nation','Technology']]){
    const result=await p.evaluate(([group,tab])=>{
      const title=document.getElementById('subTab'+tab).textContent.trim()
      const card=[...document.querySelectorAll('[data-help="'+group+'"] .help-card')].find(c=>c.querySelector('.help-card-title').textContent.trim()===title)
      card?.querySelector('button').click()
      return [title,!!card,document.getElementById('content'+tab).classList.contains('active')]
    },[group,tab])
    assert.deepEqual(result.slice(1),[true,true],tab+JSON.stringify(result))
   }
   assert.deepEqual(errors,[])
   await p.close()
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exit(1)})
