// Local polygon imports. Only paths and explicitly supported attributes cross into the game.
(function(root: ScriptRoot & Window) {
    type Row = Record<string, unknown>
    type Point = [number, number]
    type Feature = { id?: unknown; props: Row; rings: Point[][] }
    // 첫 줄은 늘 같은 안내, 둘째 줄은 무엇이 어디서 잘못됐는지 (why: compat.map.<code>)
    const fail = (why: false | true | string=false, values?: Record<string,unknown>): never => {
        throw Error(i18n(why===true ? 'map.import.limit' : 'map.import.invalid') + (typeof why==='string' ? '\n'+i18n('compat.map.'+why,values) : ''))
    }
    const row = (v:unknown):Row => v && typeof v==='object' && !Array.isArray(v) ? v as Row : fail()
    const list = (v:unknown):unknown[] => Array.isArray(v) && v.length ? v : fail()
    function point(v:unknown):Point {
        const [x,y] = list(v)
        return typeof x==='number' && typeof y==='number' && Number.isFinite(x) && Number.isFinite(y) ? [x,y] : fail('badPoint',{value:JSON.stringify(v)?.slice(0,60)??'?'})
    }
    const text = (s:unknown) => typeof s==='string' || typeof s==='number' ? String(s).trim().slice(0,100) : ''
    function preset(name:string,width:number,height:number) {
        const house:Record<string,string> = Object.create(null)
        const shapes:{key:string;tag:string;attrs:{d:string;'fill-rule':string}}[]=[]
        const provinceGeography:Record<string,Row> = Object.create(null)
        return {format:'hemicycle-districts',version:1,meta:{name},district:{mapMode:'svg',names:{house},
            svgMap:{viewBox:'0 0 '+width+' '+height,shapes}},worldMap:{version:1,provinceGeography}}
    }
    function vector(name:string,features:Feature[]) {
        let west=Infinity,east=-Infinity,south=Infinity,north=-Infinity
        if(features.length>10000) fail(true)
        for(const [i,f] of features.entries()) for(const ring of f.rings){
            const end=ring[ring.length-1]
            const where={n:i+1,name:text(f.props.name ?? f.props.NAME ?? f.id)||'?'}
            if(ring.length<4) fail('shortRing',where)
            if(ring[0][0]!==end[0] || ring[0][1]!==end[1]) fail('openRing',where)
            for(const [x,y] of ring){
                west=Math.min(west,x); east=Math.max(east,x)
                south=Math.min(south,y); north=Math.max(north,y)
            }
        }
        const w=east-west,h=north-south, scale=2000/Math.max(w,h)
        if(!(w>0 && h>0 && scale>0 && Number.isFinite(scale))) fail('flat')
        const out=preset(name,w*scale,h*scale)
        const project=(x:number)=>Math.round(x*scale*10000)/10000
        const names=out.district.names.house
        for(const [i,{id,props:p,rings}] of features.entries()){
            const code=text(id ?? p.id ?? p.ISO_A3 ?? p.ADM0_A3)
            const base='gis_'+(/^[a-zA-Z0-9_-]+$/.test(code) ? code : i+1)
            let key=base
            if(Object.hasOwn(names,key)) key=base+'_'+(i+1)
            while(Object.hasOwn(names,key)) key+='_'
            names[key]=text(p.name ?? p.NAME ?? p.NAME_EN ?? p.ADMIN) || code || key
            const d=rings.map(r=> 'M'+r.slice(0,-1).map(([x,y])=>project(x-west)+' '+project(north-y)).join('L')+'Z').join('')
            out.district.svgMap.shapes.push({key,tag:'path',attrs:{d,'fill-rule':'evenodd'}})
            out.worldMap.provinceGeography[key]={region:text(p.region ?? p.REGION_UN),state:text(p.state ?? p.NAME_1),
                terrain:text(p.terrain),terrainColor:text(p.terrainColor ?? p.fill),elevation:typeof p.elevation==='number'?p.elevation:null}
        }
        return out
    }
    function json(name:string,input:unknown) {
        const data=row(input), topo=data.type==='Topology'
        const features:Feature[]=[]
        let budget=500000
        const transform=topo && data.transform ? row(data.transform) : null
        const [sx,sy]=transform?point(transform.scale):[1,1]
        const [tx,ty]=transform?point(transform.translate):[0,0]
        function ring(v:unknown):Point[] {
            const indices=list(v)
            if(!topo){
                if((budget-=indices.length)<0) fail(true)
                return indices.map(point)
            }
            const points:Point[]=[]
            for(const id of indices){
                const arcs=list(data.arcs)
                if(typeof id!=='number'||!Number.isSafeInteger(id)||!arcs[id<0?-id-1:id]) return fail('noArc',{id:String(id).slice(0,20)})
                const arc=list(arcs[id<0?-id-1:id])
                if((budget-=arc.length)<0) fail(true)
                let x=0,y=0
                const decoded=arc.map((p):Point=>{
                    const [a,b]=point(p)
                    if(!transform) return [a,b]
                    x+=a; y+=b
                    return [(x*sx)+tx,(y*sy)+ty]
                })
                if(id<0) decoded.reverse()
                if(points.length){
                    const last=points.pop()!
                    if(last[0]!==decoded[0][0]||last[1]!==decoded[0][1]) fail()
                }
                for(const p of decoded) points.push(p)
            }
            return points
        }
        function visit(raw:unknown,depth=0){
            if(depth>12) fail()
            const f=row(raw)
            if(f.type==='FeatureCollection'||f.type==='GeometryCollection'){
                for(const child of list(f.type==='FeatureCollection'?f.features:f.geometries)) visit(child,depth+1)
                return
            }
            const g=f.type==='Feature'?row(f.geometry):f
            if(g.type!=='Polygon' && g.type!=='MultiPolygon') fail('notPolygon',{type:String(g.type ?? data.format ?? '?').slice(0,40)})
            const coords=list(topo?g.arcs:g.coordinates)
            const rings=g.type==='Polygon'?coords.map(ring):coords.flatMap(poly=>list(poly).map(ring))
            features.push({id:f.id,props:f.properties?row(f.properties):{},rings})
        }
        if(topo) {
            // Atlases often bundle land outlines with subdivisions. Never draw a second
            // overlapping land layer on top of the selectable provinces.
            let chosen:unknown, best=0
            for(const obj of Object.values(row(data.objects))){
                const layer=row(obj)
                const parts=Array.isArray(layer.geometries)?layer.geometries:[layer]
                const count=parts.filter(g=>g?.type==='Polygon'||g?.type==='MultiPolygon').length
                if(count>best){chosen=obj;best=count}
            }
            visit(chosen)
        } else visit(data)
        return vector(name,features)
    }
    function shp(name:string,buf:ArrayBuffer){
        const v=new DataView(buf), int=(at:number)=>v.getInt32(at,true)
        if(buf.byteLength<100 || v.getInt32(0)!==9994 || v.getInt32(24)*2!==buf.byteLength ||
            int(28)!==1000 || ![5,15,25].includes(int(32))) fail('badShp')
        const features:Feature[]=[]
        let total=0
        for(let offset=100;offset<buf.byteLength;){
            const start=offset+8
            if(start+4>buf.byteLength) fail()
            offset=start+v.getInt32(start-4)*2
            if(offset<start+4 || offset>buf.byteLength) fail()
            if(!int(start)) continue
            if(int(start)!==int(32)||start+44>offset) fail()
            const n=int(start+36),size=int(start+40),xy=start+44+4*n
            if(n<1 || size<n*4 || xy+16*size>offset || int(start+44)!==0) fail()
            if((total+=size)>500000) fail(true)
            const rings:Point[][]=[]
            let a=0
            for(let i=0;i<n;i++){
                const b=i===n-1?size:int(start+48+4*i)
                if(b<=a||b>size) fail()
                const ring:Point[]=[]
                for(;a<b;a++) ring.push(point([v.getFloat64(xy+a*16,true),v.getFloat64(xy+a*16+8,true)]))
                rings.push(ring)
            }
            features.push({id:v.getInt32(start-8),props:{},rings})
        }
        return vector(name,features)
    }
    async function load(file:File){
        if(file.size>48*1024*1024) fail(true)
        const name=file.name.replace(/\.[^.]+$/,'')
        if(/\.shp$/i.test(file.name)) return shp(name,await file.arrayBuffer())
        if(/\.(png|bmp)$/i.test(file.name)){
            const header=new DataView(await file.slice(0,32).arrayBuffer())
            if(header.byteLength<24) fail('badImage')
            if(header.getUint32(0)===0x89504e47 && header.getUint32(4)===0x0d0a1a0a) {
                if(header.getUint32(16)*header.getUint32(20)>16000000) fail(true)
            } else if(header.getUint16(0)!==0x424d) fail('badImage')
            const trace=root.MapTrace as {traceImage:(file:File,opts:Row)=>Promise<{width:number;height:number;regions:{color:string;d:string}[]}>}
            const {width,height,regions}=await trace.traceImage(file,{pixel:true,strictRGB:true,joinSameColor:true})
            if(!regions.length) fail()
            const out=preset(name,width,height)
            for(const {color,d} of regions){
                const key='rgb_'+color.slice(1)
                out.district.names.house[key]=color
                out.district.svgMap.shapes.push({key,tag:'path',attrs:{d,'fill-rule':'evenodd'}})
                out.worldMap.provinceGeography[key]={terrainColor:color}
            }
            return out
        }
        return json(name,root.HemiFile.parseJson(await root.HemiFile.readText(file)))
    }
    // ----- 세계 제작 엔진을 쓰는 가져오기 (GeoTIFF · 높이 그림 · SVG · CSV · WebP · JPEG · SHP 묶음 · 좌표계가 있는 자료) -----
    // 엔진(js/world-forge.js)은 처음 쓸 때만 읽는다. 일은 Worker에서 돌고 실패하거나 취소하면 아무것도 바꾸지 않는다
    type Engine=ReturnType<typeof import('../src/world-maker-engine').forgeEngine>
    type Forge=Window & {hemiForgeSource?:()=>Engine['lib'];HemiForge?:Engine['lib'];HemiGameUI:typeof import('../src/world-maker-engine')}
    let engine:Promise<Engine>|null=null
    function forge():Promise<Engine> {
        return engine??=new Promise<Engine>((resolve,reject)=>{
            const w=root as unknown as Forge, done=()=>resolve(w.HemiGameUI.forgeEngine(w.hemiForgeSource!,w.HemiForge!))
            if(w.HemiForge) return done()
            const el=document.createElement('script')
            el.src='js/world-forge.js'; el.onload=done
            el.onerror=()=>{ engine=null; el.remove(); reject(Error(i18n('maker.worldforge.err_engine'))) }
            document.head.append(el)
        })
    }
    /** 고른 파일들을 엔진이 읽는 모양으로. SVG는 여기서 도형만 꺼내고, 게임 파일은 압축을 푼다 */
    async function parse(files:File[]):Promise<unknown[]> {
        const e=await forge()
        return Promise.all(files.map(async(f)=>{
            if(/\.svg$/i.test(f.name)) return {name:f.name,drawing:(root as unknown as Forge).HemiGameUI.readDrawing(await f.text(),e.lib)}
            if(/\.(hemimap|hemiworld)$/i.test(f.name)) return {name:f.name,json:root.HemiFile.parseJson(await root.HemiFile.readText(f))}
            if(/\.json$/i.test(f.name) && f.size<32*1024*1024){ const v=root.HemiFile.parseJson(await root.HemiFile.readText(f)) as {format?:unknown}|null; if(typeof v?.format==='string') return {name:f.name,json:v} }
            return f
        }))
    }
    const problem=(e:unknown):string => {
        const x=e as {code?:string;values?:Record<string,unknown>;text?:string;message?:string}, key='maker.worldforge.err_'+x?.code
        if(!x?.code) return String(x?.message ?? e)
        const t=i18n(key,x.values)
        return (t===key?i18n('maker.worldforge.err_broken'):t)+(x.text?'\n'+x.text:'')
    }
    interface Gathered { preset:unknown; notes:string[] }
    /** 예전 방식으로 읽는 파일 하나면 그대로 load로. 나머지는 엔진으로. current는 지금 지도(.hemimap 내용)로, 높이와 표는 그 위에 얹는다 */
    async function gather(list:ArrayLike<File>,current:unknown,progress:(share:number,cancel:()=>void)=>void):Promise<Gathered|null> {
        const files=[...Array.from(list)], one=files.length===1?files[0]:null
        if(!files.length) return null
        let height=false
        if(one && /\.png$/i.test(one.name)){ const h=new DataView(await one.slice(0,29).arrayBuffer()); height=h.byteLength>25 && h.getUint8(24)===16 && (h.getUint8(25)===0||h.getUint8(25)===4) }
        if(one && !height && /\.(geojson|topojson|shp|png|bmp)$/i.test(one.name)) return {preset:await load(one),notes:[]}
        // 나머지 이름(.json · .hemimap · 이름 끝이 없는 파일)은 예전처럼 게임 지도나 GeoJSON으로 읽는다
        if(one && !height && !/\.(tiff?|webp|jpe?g|svg|csv|tsv|txt|zip|dbf|prj|cpg|shx|hemiworld|png)$/i.test(one.name)){ const data=root.HemiFile.parseJson(await root.HemiFile.readText(one)) as Row|null; if(data?.format==='hemicycle-districts') return {preset:data,notes:[]}; if(typeof data?.format!=='string') return {preset:json(one.name,data),notes:[]} }
        try {
            const e=await forge(), inputs=await parse(files), notes:string[]=[]
            const run=async(op:string,world:unknown,args:Row,from:number,to:number)=>{ const t=e.run(op,world as never,args,(d)=>progress(from+(to-from)*d,t.cancel)); progress(from,t.cancel); return await t.result as Row }
            const seen=(await run('inspect',null,{files:inputs},0,0.3)).seen as {kind:string;suits?:string;sea?:string;lines?:string[];audit?:{lossy:boolean;blended:number};heights?:unknown}
            const tall=height||seen.kind==='heights', onto=tall||seen.kind==='table'
            if(onto && !current) throw Object.assign(Error(),{code:'needMap'})
            const base=onto?(await run('fromMap',null,{map:current,seed:1},0.3,0.5)).world:null
            const fix=!!seen.audit && (seen.audit.lossy||seen.audit.blended>0)
            const got=await run('take',base,{files:inputs,options:{as:tall?'heights':'provinces',repair:fix,colors:{lines:seen.lines ?? []},...(height?{heights:{low:0,high:6000}}:{})}},0.5,0.85)
            if(got.changed) notes.push(i18n('maker.worldforge.fixedPixels',{n:got.changed}))
            if(seen.audit?.lossy) notes.push(i18n('maker.worldforge.auditLossy'))
            if(height) notes.push(i18n('maker.worldforge.height6000'))
            if(got.covered!==undefined) notes.push(i18n('maker.worldforge.'+(got.placed==='coordinates'?'placedBy':'stretched'),{n:Math.round(Number(got.covered)*100)}))
            const j=got.joined as {matched:number;unknown:number;duplicates:string[]}|undefined
            if(j) notes.push(i18n('maker.worldforge.joined',{n:j.matched,u:j.unknown,d:j.duplicates.length}))
            return {preset:(await run('map',got.world,{},0.85,1)).map,notes}
        } catch(err){ if((err as Error)?.message==='stopped') return null; throw Error(problem(err)) }
    }
    /** 세계 메이커의 작업 파일 내용(.hemiworld)을 지도(.hemimap)로 */
    async function worldMap(file:unknown):Promise<unknown> {
        try { const e=await forge(), w=(await e.run('open',null,{file}).result as Row).world; return (await e.run('map',w as never,{}).result as Row).map }
        catch(err){ throw Error(problem(err)) }
    }
    /** 세계 지도(.hemimap 내용)를 시나리오의 시작 상태로. state가 없으면 튜토리얼의 의회에서 시작한다 */
    async function start(map:unknown,state?:unknown):Promise<{kind:'save';state:unknown;saveName:string}> {
        const e=await forge(), w=root as unknown as {HemiPresets:{find(id:string):Promise<unknown>;loadState(p:unknown):Promise<unknown>};HemiWorldMapData:{read(v:unknown):Row}}
        const base=state ?? await w.HemiPresets.loadState(await w.HemiPresets.find('builtin:tutorial'))
        try {
            const next=e.lib.startWith(base as Row,w.HemiWorldMapData.read(map),i18n('maker.worldforge.ranking'))
            return {kind:'save',state:next,saveName:String((next.config as Row).nationName)}
        } catch(err){ throw Error(problem(err)) }
    }
    const api={json,shp,load,forge,parse,problem,gather,worldMap,start}
    if(typeof module!=='undefined' && module.exports) module.exports=api
    else root.HemiMapImport=api
})((typeof window==='undefined'?globalThis:window) as unknown as ScriptRoot & Window)
