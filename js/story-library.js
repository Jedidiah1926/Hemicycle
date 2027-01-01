// The Start window (index.html) reads the makers' projects (js/maker-store.js); running saves stay independent.
(function () {
    'use strict';
    const storage = window.HemiMakerStore;
    const stores = {campaign:storage.types.campaign,challenge:storage.types.challenge};
    const alertBox = msg => window.HemiUI?.alert ? HemiUI.alert(msg) : Promise.resolve(alert(msg));
    const list = storage.list, remove = storage.remove;
    const i18n = window.i18n || (key => key); // 키 번역 (js/lang.js, lang/kr.js)
    async function handoff(kind,data,start) {
        const d=JSON.parse(JSON.stringify(data));
        if(kind==='campaign'){d.starts.forEach(s=>delete s.state);d._startId=start.id;}else d.start={kind:start.kind,preset:start.preset,name:start.name};
        const name=data.title||stores[kind].name, key=kind==='campaign'?'Campaign':'Challenge';
        // Remove stale boot instructions for either story type and either start source.
        for(const k of ['hemiBootCampaign','hemiBootCampaignPending','hemiBootChallenge','hemiBootChallengePending','hemiBootPresetId','hemiBootNewSaveName','hemiBootImportedStateJSON','hemiBootImportedName','hemiBootImportPending'])sessionStorage.removeItem(k);
        const text=JSON.stringify(d);
        try{sessionStorage.setItem('hemiBoot'+key,text);}catch(e){await HemiFile.stash('boot'+key,{text});sessionStorage.setItem('hemiBoot'+key+'Pending','1');}
        if(start.kind==='save'){
            if(!start.state)throw Error(i18n('stories.err.noStartSave'));
            const text=JSON.stringify(start.state);
            try{sessionStorage.setItem('hemiBootImportedStateJSON',text);sessionStorage.setItem('hemiBootImportedName',name);}catch(e){sessionStorage.removeItem('hemiBootImportedStateJSON');await HemiFile.stash('bootImport',{name,text});sessionStorage.setItem('hemiBootImportPending','1');}
        }else {sessionStorage.setItem('hemiBootPresetId',start.preset||'builtin:tutorial');sessionStorage.setItem('hemiBootNewSaveName',name);}
        HemiLoad.go(window.HemiDev?HemiDev.playPage(data):'main.html',name);
    }
    // 시나리오 · 챌린지가 쓰는 게임 버전 · 모드 · DLC 가운데 지금 없는 것을 알리고 그래도 시작할지 묻는다 (frontend/src/content/files/needs.ts)
    async function ready(d,start) {
        const {files,mods}=HemiContent;
        await HemiDlc.ready;
        const {needs,issues}=files.contentNeeds(d,start),lost=[...issues,...files.unmetNeeds(needs,{gameVersion:HemiRelease.current,mods:mods.installedMods(window.hemicycleDesktop,localStorage),hasContent:HemiDlc.available})];
        if(!lost.length)return true;
        const text=x=>i18n('mods.issue.'+x.code,x.code==='content'?{id:HemiDlc.explain(x.id)}:mods.issueVars(x));
        return HemiUI.confirm([i18n('compat.needs.title',{name:d.title||''}),...lost.slice(0,10).map(x=>'· '+text(x)),lost.length>10?i18n('compat.more',{n:lost.length-10}):'',i18n('compat.needs.ask')].filter(Boolean).join('\n'));
    }
    const issueText=x=>(x.path?x.path+': ':'')+i18n(HemiContent.files.messageKey(x.code),x.values);
    async function launch(kind,item,startId) {
        let d=item.data;
        const broken=HemiContent.files.structureIssues(kind,d);
        if(broken.length)throw Error([i18n('compat.story.broken'),...broken.slice(0,8).map(issueText)].join('\n'));
        if(kind==='campaign'){
            const bad=HemiCampaignTools.validate(d).filter(i=>i.level==='error');if(bad.length)throw Error(bad.map(i=>i.message).join('\n'));
            if(d.starts.length>1&&!startId)return chooseStart(item);
            const start=d.starts.find(s=>s.id===startId)||d.starts[0];
            return await ready(d,start)&&handoff(kind,d,start);
        }
        d=HemiChallengeData.compile(d);
        if(!['hemicycle-challenge@1','hemicycle-scenario@1'].includes(d.format))throw Error(i18n('stories.err.notChallenge'));
        if([...d.goals,...d.failures].some(g=>g.condition==null))throw Error(i18n('stories.err.badCondition'));
        const bad=HemiContent.files.inspectChallenge(d).filter(x=>x.code==='saveBroken'||x.code==='noStartSave');
        if(bad.length)throw Error(bad.map(issueText).join('\n'));
        return await ready(d,d.start)&&handoff(kind,d,d.start||{kind:'preset',preset:'builtin:tutorial'});
    }
    function chooseStart(item) {
        const box=document.createElement('div');box.className='story-start-overlay';box.setAttribute('role','dialog');box.setAttribute('aria-modal','true');box.setAttribute('aria-label',i18n('stories.chooseStart.label'));
        HemiGameUI.storyStarts(box, i18n, item.data.starts);
        const before=document.activeElement;
        const close=()=>{box.remove();before?.focus();};
        box.querySelector('[data-cancel]').onclick=close;
        box.onkeydown=e=>{if(HemiLayers.covered(box,e))return;if(e.key==='Escape'){e.stopPropagation();close();}if(e.key==='Tab'){const els=[...box.querySelectorAll('button')],i=els.indexOf(document.activeElement);e.preventDefault();els[(i+(e.shiftKey?-1:1)+els.length)%els.length].focus();}};
        box.querySelectorAll('[data-start]').forEach(b=>b.onclick=async()=>{try{await launch('campaign',item,item.data.starts[+b.dataset.start].id);}catch(e){alertBox(e.message);}});
        document.body.appendChild(box);box.querySelector('button').focus();
    }
    // 공식 챌린지 — js/official-challenges.js에 든 것이라 저장소를 읽지 않는다. 검색은 내 챌린지와 함께 걸린다
    async function renderOfficial(query,stale) {
        const host=document.getElementById('officialChallengeList'),source=window.HemiOfficialChallenges;if(!host||!source)return;
        const names=Object.fromEntries((await HemiPresets.list()).map(p=>[p.id,p.title]));if(stale())return;
        const day=key=>new Date(key+'T00:00:00').toLocaleDateString(document.documentElement.lang||'ko',{year:'numeric',month:'long',day:'numeric'});
        const rows=source.list().filter(it=>`${it.title} ${it.data.description}`.toLowerCase().includes(query)).map(it=>({...it,meta:i18n('och.meta',{nation:names[it.preset]||'',level:i18n('och.level.'+it.level),deadline:day(it.deadline)})}));
        HemiGameUI.officialCards(host,i18n,rows);
        host.querySelectorAll('[data-play]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{await launch('challenge',rows[+b.dataset.play]);}catch(e){await alertBox(e.message);}finally{b.disabled=false;}});
    }
    let epoch=0;
    async function render() {
        const turn=++epoch,query=(document.getElementById('storySearch')?.value||'').toLowerCase();
        await renderOfficial(query,()=>turn!==epoch);if(turn!==epoch)return;
        await Promise.all(Object.entries(stores).map(async([kind,meta])=>{
            const container=document.getElementById(meta.list);if(!container)return;
            try{
                const all=(await list(kind,{light:true})).sort((a,b)=>b.updatedAt-a.updatedAt);if(turn!==epoch)return;
                const rows=all.filter(it=>`${it.title} ${it.data?.description||''}`.toLowerCase().includes(query));
                HemiGameUI.storyCards(container, i18n, rows, kind, all.length);
                container.querySelectorAll('[data-play]').forEach(b=>b.onclick=async()=>{b.disabled=true;try{const it=await storage.get(kind,rows[+b.dataset.play].id);if(!it)throw Error(i18n('stories.listFailed'));await launch(kind,it);}catch(e){await alertBox(e.message);}finally{b.disabled=false;}});
                container.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{localStorage.setItem(meta.last,rows[+b.dataset.edit].id);location.href=storage.url(kind,rows[+b.dataset.edit].id);});
                container.querySelectorAll('[data-delete]').forEach(b=>b.onclick=async()=>{
                    const it=rows[+b.dataset.delete],message=i18n('stories.deleteConfirm.'+kind,{title:it.title});
                    const ok=window.HemiUI?.confirm?await HemiUI.confirm(message):confirm(message);if(!ok)return;
                    try{await remove(kind,it.id);await render();}catch(e){alertBox(i18n('stories.deleteFailed',{error:e.message}));}
                });
            }catch(e){if(turn===epoch)container.textContent=i18n('stories.listFailed');}
        }));
    }
    document.getElementById('storySearch')?.addEventListener('input',render);
    window.HemiStoryLibrary={list,remove,launch,render};
    if(document.querySelector('[data-ss-tab="stories"]')?.getAttribute('aria-selected')==='true')render();
})();
