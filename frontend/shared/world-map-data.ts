// Data-only .hemimap compatibility and safe SVG geometry for the world map.
type JsonObject = Record<string, unknown>
interface MapShape { key: string; tag: string; attrs: Record<string, string> }
interface MapCountry { id: string; name: string; flag: string; self: boolean }
interface EconomicZone { id: string; name: string; abbr: string; color: string; desc: string }

(function(root: ScriptRoot){
    'use strict';
    const clone=<T>(x: T): T=>JSON.parse(JSON.stringify(x));
    const object=(x: unknown): x is JsonObject=>!!x&&typeof x==='object'&&!Array.isArray(x);
    const tags=new Set(['path','polygon','polyline','rect','circle','ellipse']);
    const tagOf=(sh: JsonObject)=>String(sh.tag||'path').replace(/^[\w-]+:/,''); // 예전 지도의 'ns0:path'도 path
    const attrs=new Set(['d','points','cx','cy','r','x','y','width','height','rx','ry','transform','fill-rule']);
    // 게임이 모르는 칸(다른 도구 · 더 새 판이 넣은 자료)은 버리지 않고 그대로 이어 담는다
    const extra=(x: unknown,known: string[]): JsonObject=>Object.fromEntries(Object.entries(object(x)?x:{}).filter(([k])=>!known.includes(k)&&k!=='__proto__'));
    const color=(x: unknown): x is string=>typeof x==='string'&&/^#[\da-f]{6}$/i.test(x);
    // 나라 이름으로 정하는 기본 색 — 이름 가운데 하나와 (띄어쓰기 · 대소문자를 빼고) 같으면 그 색. 여기 없는 나라는 ''
    const squash=(x: unknown)=>String(x??'').toLowerCase().replace(/[\s.'’]/g,'');
    const nationColors=new Map([
        ['#ffe6c4','일본|일본국|일본제국|Japan|Empire of Japan|日本|日本国'],
        ['#35a4ff','미국|미합중국|아메리카합중국|United States|United States of America|The United States|USA|US|アメリカ|アメリカ合衆国'],
        ['#ff2a77','영국|대영제국|연합왕국|그레이트브리튼 북아일랜드 연합왕국|그레이트브리튼 및 북아일랜드 연합왕국|United Kingdom|Great Britain|Britain|UK|United Kingdom of Great Britain and Northern Ireland|イギリス|英国'],
        ['#2295ff','프랑스|프랑스 공화국|France|French Republic|フランス'],
        ['#b20016','소련|소비에트 연방|소비에트 사회주의 공화국 연방|Soviet Union|USSR|Union of Soviet Socialist Republics|ソ連|ソビエト連邦'],
        ['#8a8a8a','독일|서독|독일연방공화국|Germany|West Germany|Federal Republic of Germany|ドイツ|西ドイツ'],
        ['#dd1a29',"중국|중화인민공화국|China|People's Republic of China|PRC|中国|中華人民共和国"],
        ['#5d5da8','유고슬라비아|유고슬라비아 사회주의 연방공화국|Yugoslavia|Socialist Federal Republic of Yugoslavia|ユーゴスラビア'],
        ['#ffbe70','인도|인도 공화국|India|Republic of India|インド'],
        ['#da0000','동독|독일민주공화국|East Germany|German Democratic Republic|GDR|東ドイツ'],
    ].flatMap(([hex,names])=>names.split('|').map((n): [string, string]=>[squash(n),hex])));
    const nationColor=(name: unknown)=>nationColors.get(squash(name))||'';
    function geometry(value: unknown): { viewBox: number[]; shapes: MapShape[] } {
        const preset=value as { format?: unknown; district?: { svgMap?: unknown } } | null | undefined;
        const source=preset?.format==='hemicycle-districts'&&preset.district?.svgMap;
        if(!object(source)||!Array.isArray(source.shapes)||!source.shapes.length)throw Error(i18n('sim.worldMapData.1'));
        const box=String(source.viewBox||'').trim().split(/[\s,]+/).map(Number);
        if(box.length!==4||!box.every(Number.isFinite)||box[2]<=0||box[3]<=0)throw Error(i18n('sim.worldMapData.2'));
        const keys=new Set();
        const shapes=source.shapes.map((sh: unknown)=>{
            if(!object(sh)||typeof sh.key!=='string'||!sh.key.trim()||keys.has(sh.key)||!tags.has(tagOf(sh))||!object(sh.attrs))throw Error(i18n('sim.worldMapData.3'));
            keys.add(sh.key);
            const clean=Object.fromEntries(Object.entries(sh.attrs).filter(([k,v])=>attrs.has(k)&&['string','number'].includes(typeof v)).map(([k,v])=>[k,String(v)]));
            if(tagOf(sh)==='path'&&!clean.d)throw Error(i18n('sim.worldMapData.4'));
            return {...extra(sh,['key','tag','attrs']),key:sh.key,tag:tagOf(sh),attrs:clean};
        });
        return {viewBox:box,shapes};
    }
    function extension(value: unknown,keys: Set<string>){
        const v: JsonObject=object(value)?value:{};
        const countries: MapCountry[]=[];const ids=new Set();
        for(const r of Array.isArray(v.countries)?v.countries:[]){
            if(!object(r)||typeof r.id!=='string'||!r.id||ids.has(r.id)||typeof r.name!=='string')continue;
            ids.add(r.id);countries.push({...extra(r,['id','name','flag','self']),id:r.id,name:r.name,flag:typeof r.flag==='string'?r.flag:'🏳',self:!!r.self});
        }
        return {...extra(v,['version','countries','owners','colors']),version:1,countries,
            owners:Object.assign(Object.create(null),Object.fromEntries(Object.entries((object(v.owners)?v.owners:{}) as JsonObject).filter(([key,id])=>keys.has(key)&&typeof id==='string'&&id))),
            colors:Object.assign(Object.create(null),Object.fromEntries(Object.entries((object(v.colors)?v.colors:{}) as JsonObject).filter(([,hex])=>color(hex))))};
    }
    // 경제권(지도상의 경제 지역) — 국가 소유권(owners)과 별도의 레이어. 한 구역은 경제권 하나 또는 미배정.
    //   { version: 1, zones: [{ id, name, abbr, color, desc }], regions: { 구역 키: 경제권 id } }
    // keys를 주면 그 지도에 있는 구역만 남긴다 (없는 구역 · 없는 경제권을 가리키는 배정은 버린다 — 다른 구역에 조용히 붙이지 않는다)
    const zoneId=(x: unknown): x is string=>typeof x==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(x);
    function economic(value: unknown,keys?: Set<string> | null){
        const v: JsonObject=object(value)?value:{};
        const zones: EconomicZone[]=[],ids=new Set();
        for(const z of Array.isArray(v.zones)?v.zones:[]){
            if(!object(z)||!zoneId(z.id)||ids.has(z.id))continue;
            ids.add(z.id);zones.push({...extra(z,['id','name','abbr','color','desc']),id:z.id,name:typeof z.name==='string'?z.name.slice(0,80):'',abbr:typeof z.abbr==='string'?z.abbr.slice(0,12):'',color:color(z.color)?z.color:'',desc:typeof z.desc==='string'?z.desc.slice(0,2000):''});
        }
        return {...extra(v,['version','zones','regions']),version:1,zones,regions:Object.assign(Object.create(null),Object.fromEntries(Object.entries((object(v.regions)?v.regions:{}) as JsonObject).filter(([key,id])=>(!keys||keys.has(key))&&typeof id==='string'&&ids.has(id))))};
    }
    // geometry가 형식을 확인하므로 그 뒤로는 구역도 파일의 모양을 믿는다
    interface DistrictFile extends JsonObject { district: { svgMap: JsonObject }; worldMap?: unknown; economicRegions?: unknown }
    const terrainColors = {
        plains:'#a8c878', forest:'#477a43', hills:'#929f62', mountain:'#94785c', plateau:'#b59a6a',
        desert:'#e5cd91', wetland:'#628f7d', farmland:'#d2c477', urban:'#85888b',
        ice:'#d8f0f5', water:'#459db5', ocean:'#286a9b'
    }
    type Terrain = keyof typeof terrainColors
    const geoName = (v:unknown) => typeof v === 'string' ? v.trim().slice(0,80) : ''
    function province(value:unknown) {
        const v = object(value) ? value : {}
        const terrain = typeof v.terrain==='string' && Object.hasOwn(terrainColors,v.terrain) ? v.terrain as Terrain : ''
        const elevation = typeof v.elevation==='number' && Number.isFinite(v.elevation) &&
            Math.abs(v.elevation)<=12000 ? v.elevation : null
        return {region:geoName(v.region), state:geoName(v.state), terrain, elevation,
            terrainColor:typeof v.terrainColor==='string' && /^#[a-f0-9]{6}$/i.test(v.terrainColor) ? v.terrainColor : ''}
    }
    const ramp:[number,number][] = [[-12000,0x081d38],[-4000,0x174873],[-200,0x438db7],
        [-1,0x91cadd],[0,0x629e55],[500,0xa6be65],[1000,0xd5ce80],[2000,0xc5a16a],
        [3000,0x997451],[5000,0xf5f7fa]]
    function elevationColor(m:number|null) {
        if(m===null || !Number.isFinite(m)) return '#35404b'
        const i=ramp.findIndex(([h])=>m<=h)
        if(i<0) return '#f5f7fa'
        if(!i) return '#081d38'
        const [low,a]=ramp[i-1], [high,b]=ramp[i], t=(m-low)/(high-low)
        return '#'+[16,8,0].map(bit=>Math.round(((a>>bit)&255)*(1-t)+((b>>bit)&255)*t)
            .toString(16).padStart(2,'0')).join('')
    }
    function read(source: unknown){
        const map=geometry(source),preset=source as DistrictFile,data=clone(preset);
        // Rebuild geometry rather than carrying untrusted SVG event/style attributes into the renderer.
        data.district.svgMap={...data.district.svgMap,viewBox:map.viewBox.join(' '),shapes:map.shapes};
        const keys=new Set(map.shapes.map(sh=>sh.key)),ext=extension(data.worldMap,keys);delete data.worldMap;
        // 파일에 경제권이 들어 있을 때만 economic을 준다 (없으면 null — 부르는 쪽이 지금 경제권을 어떻게 할지 정한다)
        const more=extra(preset.worldMap,['version','countries','owners','colors']);
        if ('provinceGeography' in more) {
            const records = more.provinceGeography
            if (!object(records)) delete more.provinceGeography
            else more.provinceGeography = Object.fromEntries(Object.entries(records)
                .filter(([key,v])=>keys.has(key) && object(v)).map(([key,v])=>[key,province(v)]))
        }
        const eco=object(data.economicRegions)?economic(data.economicRegions,keys):null;delete data.economicRegions;
        return {preset:data,owners:ext.owners,colors:ext.colors,countries:ext.countries,economic:eco,...(Object.keys(more).length?{extra:more}:{})};
    }
    // 나라마다의 모르는 칸 { 나라 id: 칸들 } — 게임의 나라 목록(국가 순위)은 이 칸을 모르므로 따로 둔다
    function countryExtras(countries: MapCountry[] | null | undefined,rename=(id: string)=>id){return Object.fromEntries((countries||[]).map(c=>[rename(c.id),extra(c,['id','name','flag','self'])]).filter(([,x])=>Object.keys(x).length));}
    interface SavedWorldMap { preset?: unknown; kept?: unknown; extra?: unknown; owners?: unknown; colors?: unknown; countries?: unknown }
    function normalize(saved: SavedWorldMap | null | undefined){if(!saved?.preset)return null;const kept=object(saved.kept)&&Object.keys(saved.kept).length?{kept:clone(saved.kept)}:{};return {...read({...clone(saved.preset as JsonObject),worldMap:{...(object(saved.extra)?saved.extra:{}),owners:saved.owners,colors:saved.colors,countries:saved.countries}}),...kept};}
    function write(state: SavedWorldMap,countries?: { id: string }[] | null,eco?: { zones?: unknown } | null){
        const out=clone(state.preset as DistrictFile),keys=new Set(geometry(out).shapes.map(sh=>sh.key));
        const kept: JsonObject=object(state.kept)?state.kept:{};
        out.worldMap=extension({...(object(state.extra)?state.extra:{}),owners:state.owners,colors:state.colors,countries:((countries||state.countries||[]) as { id: string }[]).map(c=>object(c)&&Object.hasOwn(kept,c.id)?{...extra(kept[c.id],['id','name','flag','self']),...c}:c)},keys);
        delete out.economicRegions;
        if(eco&&Array.isArray(eco.zones)&&eco.zones.length)out.economicRegions=economic(eco,keys);
        return out;
    }
    // 고도 격자 (.hemimap의 worldMap.relief · 세이브의 worldMap.extra.relief). 적는 쪽은 src/core/worldforge/export.ts
    // 칸마다 왼쪽과의 차이를 zigzag varint로 적고, 0 뒤에는 이어진 0의 수가 온다. 모르는 곳은 -32768
    function relief(value: unknown): { width: number; height: number; data: Int16Array; box: number[]; source: 'real' | 'generated' } | null {
        const r=object(value)&&object(value.relief)?value.relief:null,w=r?.width,h=r?.height,step=r?.step,box=r?.box;
        if(!r||r.version!==1||typeof w!=='number'||typeof h!=='number'||!Number.isInteger(w)||!Number.isInteger(h)||w<1||h<1||w*h>4e6||typeof step!=='number'||!(step>0)||typeof r.data!=='string'||
            !Array.isArray(box)||box.length!==4||!box.every(Number.isFinite)||!(box[2]>0&&box[3]>0))return null;
        let bytes='';
        try{bytes=atob(r.data);}catch{return null;}
        const data=new Int16Array(w*h);let at=0,last=0,i=0;
        const next=()=>{let v=0,shift=0,c=128;while(c&128&&at<bytes.length){c=bytes.charCodeAt(at++);v|=(c&127)<<shift;shift+=7;}return v>>>0;};
        while(i<data.length&&at<bytes.length){
            const z=next(),d=(z>>>1)^-(z&1);last+=d;
            const n=d?1:1+Math.min(next(),data.length-i-1),v=last===-32768?last:last*step;
            data.fill(v,i,i+n);i+=n;
        }
        return i===data.length&&at===bytes.length?{width:w,height:h,data,box:[...box] as number[],source:r.source==='real'?'real':'generated'}:null;
    }
    const api={relief,terrainColors,province,elevationColor,geometry,extension,economic,countryExtras,zoneId,read,normalize,write,color,nationColor,clone};
    if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.HemiWorldMapData=api;
})((typeof window === 'undefined' ? globalThis : window) as unknown as ScriptRoot);
