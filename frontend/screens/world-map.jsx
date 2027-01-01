// World > Map: territory painting is independent of the electoral district map.
(function () {
    'use strict';
    if (!document.getElementById('mainContentWorld')) return;
    const D = HemiWorldMapData,
        NS = 'http://www.w3.org/2000/svg';
    const palette = ['#437fa2', '#c34e4e', '#8f72ac', '#b49c47', '#5b986d', '#bf8052', '#599e9d', '#a76c8e'];
    // 직접 고른 국가 색 { 국가 id: 색 } — 세계지도 파일이 없어도 정할 수 있게 지도(S)와 따로 두고 worldColors 칸에 저장한다. 고르지 않은 나라는 기본 색(autoColor)
    let C = Object.create(null);
    let S = null,
        revision = 0,
        loadRequest = 0,
        selected = '',
        country = '',
        tool = 'paint',
        camera = null,
        baseBox = null,
        pan = null,
        stroke = null,
        past = [],
        future = [],
        nodes = new Map(),
        keyList = [],
        index = new Map(),
        virtual = false, // 도형이 많은 지도: 가리키거나 고른 구역만 SVG 도형으로 만든다
        hovered = '',
        // 전쟁 · 지리 화면(js/features/war.js · geography.js)이 붙이는 레이어 — 이 지도의 구역 · 카메라 · 확대를 함께 쓰고 그림과 명령만 따로 맡는다. 이름은 세계 메뉴의 탭 이름과 같다
        boards = new Map();
    const board = () => boards.get(layer) || null;
    // 그리기 엔진 (js/map-view.js). 없거나 쓰지 않으면 모든 구역을 SVG로 그린다
    const V = window.HemiMapView,
        MANY = 400;
    // 경제권(지도상의 경제 지역) — 국가 영토(S.owners)와 별도의 레이어. 같은 지도 · 같은 붓으로 칠하되 자료 · 실행 취소 기록 · 저장 칸(economicRegions)이 따로다.
    // layer: 지금 지도가 보여 주고 칠하는 레이어 ('owners' = 국가 영토, 'zones' = 경제권). 세계 › 지도 / 세계 › 경제권 탭을 따라간다
    let E = D.economic(null),
        layer = 'owners',
        zone = '',
        zPast = [],
        zFuture = [];
    const zoneOf = (key) => (Object.hasOwn(E.regions, key) ? E.regions[key] : '');
    const zoneById = (id) => E.zones.find((z) => z.id === id);
    const zoneColor = (z) => (D.color(z.color) ? z.color : palette[E.zones.indexOf(z) % palette.length]);
    const zoneLabel = (z) => z.name || z.abbr || z.id;
    // 시나리오의 플레이 규칙이 직접 수정을 잠갔는지 (js/campaign.js lockReason) — 잠겼으면 이유(글자), 아니면 ''. 시나리오 효과(applyOwners · applyZones)는 잠금과 상관없다
    const lockWhy = (which) => {
        try {
            return window.HemiCampaign?.lockReason?.(which) || '';
        } catch (e) {
            return '';
        }
    };
    const lockedNow = () => lockWhy(layer === 'zones' ? 'economicRegions' : 'worldMap');
    const rows = () => window.HemiHistory?.ranking?.rows || [];
    const name = (r) =>
        r.self
            ? document.getElementById('nationNameInput').value.trim() || i18n('sim.history.173')
            : r.name || i18n('sim.worldMap.1');
    const snapshot = () =>
        rows().map((r) => ({ id: String(r.id), name: name(r), flag: r.flag || '🏳', self: !!r.self }));
    // 구역을 한꺼번에 칠하는 동안에는 나라와 색을 한 번씩만 찾는다
    let memo = null;
    const once = (kind, id, find) => {
        if (!memo) return find();
        const k = kind + id;
        if (!memo.has(k)) memo.set(k, find());
        return memo.get(k);
    };
    const bulk = (run) => {
        if (memo) return run();
        memo = new Map();
        try {
            return run();
        } finally {
            memo = null;
        }
    };
    const countryOf = (id) => once('r', id, () => rows().find((r) => String(r.id) === String(id)));
    // 기본 색: 이름이 알려진 나라는 정해 둔 색, 나머지는 id로 고른 팔레트 색 (순서가 바뀌거나 다른 나라를 지워도 그대로)
    const autoColor = (r) =>
        D.nationColor(name(r)) ||
        palette[[...String(r.id)].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % palette.length];
    const colorOf = (id) =>
        once('c', id, () => {
            const r = countryOf(id);
            return r ? C[String(id)] || autoColor(r) : '#35404b';
        });
    // 예전 판은 목록 순서대로 팔레트 색을 모든 나라에 적어 두었다 — 그 색은 고른 것이 아니므로, 기본 색이 정해진 나라면 버린다. list: 그 색을 적은 파일의 나라 목록
    const chosenColors = (colors, list) =>
        Object.assign(
            Object.create(null),
            Object.fromEntries(
                Object.entries(colors || {}).filter(([id, hex]) => {
                    const i = list.findIndex((r) => String(r.id) === id),
                        named = i < 0 ? '' : D.nationColor(list[i].name || name(list[i]));
                    return (
                        D.color(hex) &&
                        !(named && (hex.toLowerCase() === named || hex.toLowerCase() === palette[i % palette.length]))
                    );
                })
            )
        );
    const allColors = () => Object.fromEntries(rows().map((r) => [String(r.id), colorOf(r.id)])); // 지도 파일 · 세이브의 지도 칸에는 보이는 색을 모두 적는다 (맵 메이커와 예전 판이 읽는다)
    const ownerOf = (key) => (S && Object.hasOwn(S.owners, key) ? S.owners[key] : '');
    const regionName = (key) => S?.preset.district.names?.house?.[key] || key;
    // 칠할 때마다 세이브 전체를 그 자리에서 쓰면 큰 세이브에서 붓질이 끊긴다 — 잠깐 모았다가 한 번에 저장한다 (떠나거나 닫을 때는 js/main.js가 바로 마친다)
    const save = () => {
        try {
            if (window.saveActiveSoon) window.saveActiveSoon();
            else window.saveActiveNow?.(true);
        } catch (e) {
            /* autosave retains the same state */
        }
    };
    const host = document.getElementById('mainContentWorld'),
        bar = host.querySelector('.sub-tab-container');
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'sub-tab-btn';
    tab.id = 'subTabWorldmap';
    tab.textContent = i18n('sim.popvote.51');
    tab.onclick = () => switchSubTab('world', 'worldmap');
    bar.insertBefore(tab, bar.firstChild);
    const geoText = k => i18n('sim.geo.'+k);
    const controls = document.createElement('div');
    controls.id = 'contentWorldmap';
    controls.className = 'sub-tab-content';
    HemiGameUI.surface(
        controls,
        <section className={'wm-controls'}>
            <h3>{i18n('sim.worldMap.6')}</h3>
            <p className={'wm-dim'}>{i18n('sim.worldMap.7')}</p>
            {'\n    '}
            <div className={'wm-row'}>
                <button type={'button'} className={'wm-btn'} id={'wmOpen'}>
                    {i18n('sim.worldMap.8')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'wmExport'}>
                    {i18n('sim.main.16')}
                </button>
                <input type="file" id="wmFile" accept=".png,.bmp,.geojson,.json,.topojson,.shp,.dbf,.prj,.cpg,.shx,.zip,.tif,.tiff,.webp,.jpg,.jpeg,.svg,.csv,.tsv,.hemimap,.hemiworld" multiple hidden />
            </div>
            {'\n    '}
            <p id={'wmStatus'} className={'wm-dim'} role={'status'}>
                {i18n('maker.worldforge.importHint')}
            </p>
            <p id="wmLock" className="wm-lock" role="status" hidden></p>
            {'\n    '}
            <div id="wmGeo" hidden>
                <label>{geoText('mode')}
                    <select id="wmView" defaultValue="territory">
                        {['territory','region','state','terrain','elevation'].map(k =>
                            <option key={k} value={k}>{geoText(k)}</option>)}
                    </select>
                </label>
                <div id="wmGeoEdit" hidden>
                    <div id="wmRamp" hidden>−4,000 → 0 → 5,000 m</div>
                    <p id="wmProvince" aria-live="polite" />
                    <fieldset id="wmFields">
                        {['region','state'].map(k => <label key={k}>{geoText(k)}
                            <input type="text" id={'wmGeo'+k} maxLength={80}/>
                        </label>)}
                        <label>{geoText('terrain')}
                            <select id="wmTerrain">
                                <option value="">{geoText('none')}</option>
                                {Object.keys(D.terrainColors).map(k =>
                                    <option key={k} value={k}>{geoText(k)}</option>)}
                            </select>
                        </label>
                        <label>{geoText('elevation')} (m)
                            <input id="wmElevation" type="number" step="any" min="-12000" max="12000"/>
                        </label>
                        <div className="wm-row">
                            <label><input type="checkbox" id="wmOverride"/> {geoText('color')}</label>
                            <input type="color" id="wmTerrainColor" aria-label={geoText('color')}/>
                        </div>
                        <button type="button" className="wm-btn" id="wmGeoApply">{geoText('apply')}</button>
                    </fieldset>
                    <div className="wm-row">
                        <button type="button" className="wm-btn" id="wmGeoUndo">{geoText('undo')}</button>
                        <button type="button" className="wm-btn" id="wmGeoRedo">{geoText('redo')}</button>
                    </div>
                </div>
            </div>
            <div id="wmTerritory">
            <label htmlFor={'wmCountry'}>{i18n('sim.worldMap.2')}</label>
            <div className={'wm-row'}>
                <select id={'wmCountry'} aria-label={i18n('sim.worldMap.2')}></select>
                <input type={'color'} id={'wmColor'} aria-label={i18n('sim.worldMap.3')} />
                <button type={'button'} className={'wm-btn'} id={'wmColorReset'}>
                    {i18n('sim.worldMap.70')}
                </button>
            </div>
            {'\n    '}
            <div className={'wm-row wm-tools'} role={'group'} aria-label={i18n('sim.worldMap.4')}>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.wmTool;
                        updateControls();
                    })}
                    data-wm-tool="paint"
                >
                    {i18n('sim.worldMap.10')}
                </button>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.wmTool;
                        updateControls();
                    })}
                    data-wm-tool="inspect"
                >
                    {i18n('sim.worldMap.11')}
                </button>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.wmTool;
                        updateControls();
                    })}
                    data-wm-tool="erase"
                >
                    {i18n('sim.worldMap.12')}
                </button>
            </div>
            {'\n    '}
            <p className={'wm-dim'}>{i18n('sim.worldMap.13')}</p>
            {'\n    '}
            <div className={'wm-row'}>
                <button type={'button'} className={'wm-btn'} id={'wmUndo'}>
                    {i18n('sim.worldMap.14')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'wmRedo'}>
                    {i18n('sim.worldMap.15')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'wmClear'}>
                    {i18n('sim.worldMap.16')}
                </button>
            </div>
            {'\n    '}
            <div className={'wm-region'} id={'wmRegion'} aria-live={'polite'}>
                {i18n('sim.worldMap.17')}
            </div>
            {'\n    '}
            <h4>{i18n('sim.worldMap.18')}</h4>
            <div id={'wmLegend'}></div>
            <div className={'wm-row'}>
                <input
                    type={'text'}
                    id={'wmNewName'}
                    placeholder={i18n('sim.worldMap.5')}
                    aria-label={i18n('sim.worldMap.5')}
                />
                <button type={'button'} className={'wm-btn'} id={'wmAddCountry'}>
                    {i18n('sim.worldMap.19')}
                </button>
            </div>
            {'\n    '}
            <button type={'button'} className={'wm-btn'} id={'wmRanking'}>
                {i18n('sim.worldMap.20')}
            </button>
            </div>
        </section>
    );
    host.appendChild(controls);
    // 세계 › 경제권 — 사이드 메뉴의 잠긴 칸(1.7.1) 자리에 실제 탭
    const ecoTab = document.createElement('button');
    ecoTab.type = 'button';
    ecoTab.className = 'sub-tab-btn';
    ecoTab.id = 'subTabEconblocs';
    ecoTab.textContent = i18n('sim.sidenav.2');
    ecoTab.onclick = () => switchSubTab('world', 'econblocs');
    const blocsTab = document.getElementById('subTabBlocs');
    if (blocsTab && blocsTab.parentElement === bar) bar.insertBefore(ecoTab, blocsTab.nextSibling);
    else bar.appendChild(ecoTab);
    const eco = document.createElement('div');
    eco.id = 'contentEconblocs';
    eco.className = 'sub-tab-content';
    HemiGameUI.surface(
        eco,
        <section className={'wm-controls we-controls'}>
            <h3>{i18n('sim.sidenav.2')}</h3>
            <p className={'wm-dim'}>{i18n('sim.worldMap.26')}</p>
            {'\n    '}
            <p id={'weStatus'} className={'wm-dim'} role={'status'}></p>
            <p id="weLock" className="wm-lock" role="status" hidden></p>
            {'\n    '}
            <h4>{i18n('sim.worldMap.27')}</h4>
            <div id={'weLegend'}></div>
            {'\n    '}
            <div className={'wm-row'}>
                <input
                    type={'text'}
                    id={'weNewName'}
                    placeholder={i18n('sim.worldMap.21')}
                    aria-label={i18n('sim.worldMap.22')}
                    maxLength={'80'}
                />
                <button type={'button'} className={'wm-btn'} id={'weAdd'}>
                    {i18n('sim.worldMap.28')}
                </button>
            </div>
            {'\n    '}
            <div id={'weEdit'}></div>
            {'\n    '}
            <div className={'wm-row wm-tools'} role={'group'} aria-label={i18n('sim.worldMap.23')}>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.weTool;
                        updateControls();
                    })}
                    data-we-tool="paint"
                >
                    {i18n('sim.worldMap.29')}
                </button>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.weTool;
                        updateControls();
                    })}
                    data-we-tool="inspect"
                >
                    {i18n('sim.worldMap.11')}
                </button>
                <button
                    type="button"
                    className="wm-btn"
                    onClick={HemiGameUI.handle((b) => {
                        tool = b.dataset.weTool;
                        updateControls();
                    })}
                    data-we-tool="erase"
                >
                    {i18n('sim.worldMap.12')}
                </button>
            </div>
            {'\n    '}
            <p className={'wm-dim'}>{i18n('sim.worldMap.30')}</p>
            {'\n    '}
            <div className={'wm-row'}>
                <button type={'button'} className={'wm-btn'} id={'weUndo'}>
                    {i18n('sim.worldMap.14')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'weRedo'}>
                    {i18n('sim.worldMap.15')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'weClear'}>
                    {i18n('sim.worldMap.16')}
                </button>
            </div>
            {'\n    '}
            <div className={'wm-region'} id={'weRegion'} aria-live={'polite'}>
                {i18n('sim.worldMap.31')}
            </div>
            {'\n    '}
            <h4>{i18n('sim.worldMap.32')}</h4>
            <div className={'wm-row'}>
                <input
                    type={'search'}
                    id={'weSearch'}
                    placeholder={i18n('sim.worldMap.24')}
                    aria-label={i18n('sim.worldMap.25')}
                />
                <label className={'we-check'}>
                    <input type={'checkbox'} id={'weOnlyFree'} />
                    {i18n('sim.worldMap.33')}
                </label>
            </div>
            <div id={'weFound'}></div>
        </section>
    );
    host.appendChild(eco);
    const ref = document.getElementById('dispTabRanking') || document.getElementById('dispTabCabinet');
    const disp = document.createElement('button');
    disp.type = 'button';
    disp.className = 'disp-tab-btn';
    disp.id = 'dispTabWorldmap';
    disp.dataset.tab = 'worldmap';
    disp.style.display = 'none';
    HemiGameUI.surface(
        disp,
        <>
            <span className={'disp-tab-label'}>{i18n('sim.worldMap.6')}</span>
            <span
                data-ic={''}
                className={'disp-tab-close'}
                role={'button'}
                tabIndex={'0'}
                aria-label={i18n('sim.worldMap.34')}
            >
                ✕
            </span>
        </>
    );
    disp.onclick = () => switchDispTab('worldmap');
    const close = () => window.closeDispTab('worldmap');
    disp.querySelector('.disp-tab-close').onclick = (e) => {
        e.stopPropagation();
        close();
    };
    disp.querySelector('.disp-tab-close').onkeydown = (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    };
    ref.parentElement.insertBefore(disp, ref.nextSibling);
    const panel = document.createElement('div');
    panel.id = 'dispPanelWorldmap';
    panel.className = 'disp-panel';
    HemiGameUI.surface(
        panel,
        <section className={'wm-board'}>
            <div className={'wm-row wm-toolbar'}>
                <strong>{i18n('sim.worldMap.6')}</strong>
                <span className={'wm-seg'} role={'group'} aria-label={i18n('sim.worldMap.35')}>
                    <button
                        type="button"
                        className="wm-btn"
                        onClick={HemiGameUI.handle((b) =>
                            switchSubTab('world', b.dataset.wmLayer === 'zones' ? 'econblocs' : 'worldmap')
                        )}
                        data-wm-layer="owners"
                    >
                        {i18n('sim.worldMap.38')}
                    </button>
                    <button
                        type="button"
                        className="wm-btn"
                        onClick={HemiGameUI.handle((b) =>
                            switchSubTab('world', b.dataset.wmLayer === 'zones' ? 'econblocs' : 'worldmap')
                        )}
                        data-wm-layer="zones"
                    >
                        {i18n('sim.sidenav.2')}
                    </button>
                    <button
                        type="button"
                        className="wm-btn"
                        onClick={() => switchSubTab('world', 'war')}
                        data-wm-layer="war"
                        hidden
                    >
                        {i18n('pv.war.tab')}
                    </button>
                    <button
                        type="button"
                        className="wm-btn"
                        onClick={() => switchSubTab('world', 'geography')}
                        data-wm-layer="geography"
                        hidden
                    >
                        {i18n('pv.geography.tab')}
                    </button>
                    <button
                        type="button"
                        className="wm-btn"
                        onClick={() => switchSubTab('world', 'cartography')}
                        data-wm-layer="cartography"
                        hidden
                    >
                        {i18n('pv.cartography.tab')}
                    </button>
                </span>
                <span className={'wm-grow'}></span>
                <button
                    data-ic={''}
                    type={'button'}
                    className={'wm-btn'}
                    id={'wmZoomOut'}
                    aria-label={i18n('sim.worldMap.36')}
                >
                    ➖
                </button>
                <span id={'wmZoom'}>100%</span>
                <button
                    data-ic={''}
                    type={'button'}
                    className={'wm-btn'}
                    id={'wmZoomIn'}
                    aria-label={i18n('sim.worldMap.37')}
                >
                    ➕
                </button>
                <button type={'button'} className={'wm-btn'} id={'wmFit'}>
                    {i18n('sim.worldMap.39')}
                </button>
                <button type={'button'} className={'wm-btn'} id={'wmFull'} aria-pressed={'false'}>
                    {i18n('pv.cartography.full')}
                </button>
            </div>
            <div id={'wmViewport'} className={'wm-viewport'}>
                <p className={'wm-empty'} id={'wmEmpty'}>
                    {i18n('sim.worldMap.40')}
                </p>
                <svg id="wmSvg" xmlns={NS} role="group" aria-label={i18n('sim.worldMap.41')} tabIndex="0" hidden></svg>
            </div>
        </section>
    );
    const panelRef = document.getElementById('dispPanelRanking') || document.getElementById('dispPanelCabinet');
    panelRef.parentElement.insertBefore(panel, panelRef.nextSibling);
    const $ = (id) => document.getElementById(id),
        svg = $('wmSvg');
    function status(text) {
        $('wmStatus').textContent = text;
    }
    let geoMode = 'territory', geoPast = [], geoFuture = [], editedKey = null;
    const geoActive = () => layer === 'owners' && geoMode !== 'territory';
    const regionNames = new Map();
    const geoRecords = () => S?.extra?.provinceGeography;
    function provinceAt(key) {
        const records = geoRecords();
        if (records && Object.hasOwn(records,key)) return D.province(records[key]);
        const areas = S?.preset.regions?.districtRegionMap?.house;
        const id = areas && Object.hasOwn(areas,key) ? areas[key] : null;
        const region = typeof id === 'string' || typeof id === 'number' ? String(id) : '';
        return D.province({region: regionNames.get(region) || region});
    }
    function geoFill(v) {
        if (geoMode === 'elevation') return D.elevationColor(v.elevation);
        if (geoMode === 'terrain') return v.terrainColor || D.terrainColors[v.terrain] || '#35404b';
        if (!v[geoMode]) return '#35404b';
        const label = geoMode === 'state' ? JSON.stringify([v.region,v.state]) : v.region;
        let hash = 0;
        for (const c of label) hash = (Math.imul(hash, 31) + c.codePointAt(0)) | 0;
        return 'hsl(' + (Math.imul(hash, 137) >>> 0) % 360 + ',48%,46%)';
    }
    function geoTitle(key,v) {
        return [v.region,v.state,regionName(key),v.terrain && geoText(v.terrain),
            v.elevation !== null && v.elevation+' m'].filter(Boolean).join(' · ');
    }
    function syncColor() {
        const custom = $('wmOverride').checked;
        $('wmTerrainColor').disabled = !custom;
        if (!custom) $('wmTerrainColor').value = D.terrainColors[$('wmTerrain').value] || '#35404b';
    }
    function showGeo() {
        $('wmGeo').hidden = !S;
        $('wmTerritory').hidden = !!S && geoMode !== 'territory';
        $('wmGeoEdit').hidden = geoMode === 'territory';
        if (!S || !geoActive()) return;
        const locked = !!lockWhy('worldMap');
        $('wmRamp').hidden = geoMode !== 'elevation';
        $('wmFields').disabled = locked || !selected;
        $('wmGeoUndo').disabled = locked || !geoPast.length;
        $('wmGeoRedo').disabled = locked || !geoFuture.length;
        if (editedKey === selected) return;
        editedKey = selected;
        const v = provinceAt(selected);
        $('wmProvince').textContent = selected ? geoText('province')+' · '+geoTitle(selected,v) : geoText('pick');
        $('wmGeoregion').value = v.region;
        $('wmGeostate').value = v.state;
        $('wmTerrain').value = v.terrain;
        $('wmElevation').value = v.elevation ?? '';
        $('wmOverride').checked = !!v.terrainColor;
        $('wmTerrainColor').value = v.terrainColor || '#35404b';
        syncColor();
    }
    function writeGeo(key,value) {
        const extra = S.extra ??= {};
        const records = extra.provinceGeography ??= Object.create(null);
        if (value === undefined) delete records[key];
        else Object.defineProperty(records,key,{value,enumerable:true,configurable:true,writable:true});
        if (!Object.keys(records).length) delete extra.provinceGeography;
        if (!Object.keys(extra).length) delete S.extra;
        editedKey = null;
        styleRegion(key);
        showGeo();
        save();
        window.HemiGeography?.touch('provinces');
    }
    $('wmView').onchange = e => {
        if (stroke) finish();
        geoMode = e.target.value;
        editedKey = null;
        repaint();
    };
    $('wmTerrain').onchange = $('wmOverride').onchange = syncColor;
    $('wmGeoApply').onclick = () => {
        if (!S || !selected || !geoActive() || lockedNow()) return;
        const input = $('wmElevation');
        if (!input.reportValidity()) return;
        const records = geoRecords();
        const before = records && Object.hasOwn(records,selected) ? records[selected] : undefined;
        const after = D.province({region:$('wmGeoregion').value,state:$('wmGeostate').value,
            terrain:$('wmTerrain').value,elevation:input.valueAsNumber,
            terrainColor:$('wmOverride').checked ? $('wmTerrainColor').value : ''});
        geoPast.push({key:selected,before,after});
        if (geoPast.length>30) geoPast.shift();
        geoFuture = [];
        writeGeo(selected,after);
    };
    function replayGeo(from,to,field) {
        if (!S || !geoActive() || lockedNow() || !from.length) return;
        const change = from.pop();
        to.push(change);
        writeGeo(change.key,change[field]);
    }
    $('wmGeoUndo').onclick = () => replayGeo(geoPast,geoFuture,'before');
    $('wmGeoRedo').onclick = () => replayGeo(geoFuture,geoPast,'after');
    function updateControls() {
        showGeo();
        const list = rows();
        if (!countryOf(country)) country = String((list.find((r) => r.self) || list[0])?.id || '');
        HemiGameUI.choices($('wmCountry'), { items: list.map((r) => ({ value: r.id, label: name(r) })) });
        $('wmCountry').value = country;
        $('wmColor').value = colorOf(country);
        $('wmColor').disabled = !country;
        $('wmColorReset').disabled = !C[country];
        for (const id of ['wmZoomOut', 'wmZoomIn', 'wmFit', 'wmFull']) $(id).disabled = !S;
        $('wmExport').disabled = !S;
        $('wmClear').disabled = !S;
        $('wmUndo').disabled = !past.length;
        $('wmRedo').disabled = !future.length;
        controls
            .querySelectorAll('[data-wm-tool]')
            .forEach((b) => b.setAttribute('aria-pressed', String(tool === b.dataset.wmTool)));
        const counts = new Map();
        let assigned = 0;
        if (S) bulk(() =>
            Object.keys(S.owners).forEach((key) => {
                const id = ownerOf(key);
                if (countryOf(id)) {
                    counts.set(id, (counts.get(id) || 0) + 1);
                    assigned++;
                }
            }));
        const lw = lockWhy('worldMap');
        // 색 네모는 누르면 그 나라의 색을 고르는 칸, 이름은 칠할 나라를 고르는 단추
        HemiGameUI.countries($('wmLegend'), {
            items: list.map((r) => ({
                id: String(r.id),
                name: name(r),
                color: colorOf(r.id),
                count: counts.get(String(r.id)) || 0,
                title: i18n('sim.worldMap.71', { name: name(r) }),
            })),
            active: country,
            locked: !!lw,
            tint,
            save,
            pick(id) {
                country = id;
                tool = 'paint';
                updateControls();
            },
        });
        if (S) {
            const n = S.preset.district.svgMap.shapes.length;
            status(
                i18n('sim.worldMap.42', {
                    name: S.preset.meta?.name || i18n('sim.worldMap.6'),
                    v: n,
                    assigned,
                    assigned2: n - assigned,
                })
            );
        } else status(i18n('map.import.hint'));
        if (selected && S) {
            const id = ownerOf(selected),
                r = countryOf(id);
            $('wmRegion').textContent = `${regionName(selected)} · ${r ? name(r) : i18n('sim.worldMap.43')}`;
        } else $('wmRegion').textContent = i18n('sim.worldMap.17');
        panel.querySelectorAll('[data-wm-layer]').forEach((b) => {
            b.setAttribute('aria-pressed', String(layer === b.dataset.wmLayer));
            b.disabled = !S;
            if (['war', 'geography', 'cartography'].includes(b.dataset.wmLayer)) b.hidden = !boards.has(b.dataset.wmLayer);
        });
        // 직접 수정이 잠긴 시나리오 — 이유를 보여 주고 바꾸는 조작을 끈다 (구역 확인 · 확대/이동 · 내보내기는 그대로)
        $('wmLock').hidden = !lw;
        $('wmLock').textContent = lw ? '🔒 ' + lw : '';
        if (lw) {
            for (const id of [
                'wmOpen',
                'wmClear',
                'wmUndo',
                'wmRedo',
                'wmAddCountry',
                'wmNewName',
                'wmColor',
                'wmColorReset',
            ])
                $(id).disabled = true;
            controls.querySelectorAll('[data-wm-tool]').forEach((b) => {
                b.disabled = b.dataset.wmTool !== 'inspect';
                b.setAttribute('aria-pressed', String(b.dataset.wmTool === 'inspect'));
            });
        } else {
            for (const id of ['wmOpen', 'wmAddCountry', 'wmNewName']) $(id).disabled = false;
            controls.querySelectorAll('[data-wm-tool]').forEach((b) => {
                b.disabled = false;
            });
        }
        updateEcon();
    }
    // ----- 경제권 화면 (세계 › 경제권) -----
    function zoneCounts() {
        const counts = new Map();
        let assigned = 0;
        if (S)
            for (const sh of S.preset.district.svgMap.shapes) {
                const z = zoneById(zoneOf(sh.key));
                if (z) {
                    counts.set(z.id, (counts.get(z.id) || 0) + 1);
                    assigned++;
                }
            }
        return { counts, assigned };
    }
    function updateEcon() {
        if (!zoneById(zone)) zone = E.zones[0]?.id || '';
        const { counts, assigned } = zoneCounts(),
            n = S ? S.preset.district.svgMap.shapes.length : 0;
        $('weStatus').textContent = S
            ? i18n('sim.worldMap.44', {
                  name: S.preset.meta?.name || i18n('sim.worldMap.6'),
                  zones: E.zones.length,
                  v: n,
                  assigned,
                  assigned2: n - assigned,
              })
            : i18n('sim.worldMap.45');
        HemiGameUI.zones($('weLegend'), {
            items: E.zones.map((z) => ({
                id: z.id,
                name: zoneLabel(z),
                color: zoneColor(z),
                abbr: z.name ? z.abbr : '',
                count: counts.get(z.id) || 0,
            })),
            active: zone,
            empty: i18n('sim.worldMap.46'),
            pick(id) {
                zone = id;
                tool = 'paint';
                renderZoneEdit();
                updateControls();
            },
        });
        eco.querySelectorAll('[data-we-tool]').forEach((b) =>
            b.setAttribute('aria-pressed', String(tool === b.dataset.weTool))
        );
        $('weUndo').disabled = !zPast.length;
        $('weRedo').disabled = !zFuture.length;
        $('weClear').disabled = !S || !Object.keys(E.regions).length;
        $('weAdd').disabled = false;
        const zw = lockWhy('economicRegions');
        $('weLock').hidden = !zw;
        $('weLock').textContent = zw ? '🔒 ' + zw : '';
        if (zw) {
            for (const id of ['weAdd', 'weNewName', 'weUndo', 'weRedo', 'weClear']) $(id).disabled = true;
            eco.querySelectorAll('[data-we-tool]').forEach((b) => {
                b.disabled = b.dataset.weTool !== 'inspect';
                b.setAttribute('aria-pressed', String(b.dataset.weTool === 'inspect'));
            });
        } else {
            $('weNewName').disabled = false;
            eco.querySelectorAll('[data-we-tool]').forEach((b) => {
                b.disabled = false;
            });
        }
        if (
            !$('weEdit').dataset.zone ||
            $('weEdit').dataset.zone !== zone ||
            $('weEdit').dataset.locked !== String(!!zw)
        )
            renderZoneEdit();
        else renderZoneStats();
        if (selected && S) {
            const z = zoneById(zoneOf(selected)),
                r = countryOf(ownerOf(selected));
            $('weRegion').textContent = i18n('sim.worldMap.47', {
                selected: regionName(selected),
                z: z ? zoneLabel(z) : i18n('sim.worldMap.43'),
                r: r ? name(r) : i18n('sim.worldMap.43'),
            });
        } else $('weRegion').textContent = i18n('sim.worldMap.31');
        renderFound();
    }
    // 고른 경제권의 통계 — 구역 수와 소유 국가 분포. 인구 · 생산 자료와 정책 · 투자 · 물류는 바로 아래(js/econ-zones.js)에서 다루고, 여기서는 자료가 있는 구역 수만 적는다
    // (나라 전체 지표를 구역 수로 나눈 값을 지역 통계처럼 보여 주지 않는다)
    async function addCountry(id, z) {
        if (!S || !id || layer !== 'zones' || lockedNow() || !countryOf(id) || zoneById(zone) !== z) return;
        const keys = S.preset.district.svgMap.shapes
            .map((sh) => sh.key)
            .filter((key) => String(ownerOf(key)) === id && zoneOf(key) !== z.id);
        if (!keys.length) return;
        const moved = keys.filter((key) => zoneOf(key)).length;
        const token = revision;
        if (
            moved &&
            !(await HemiUI.confirm(
                i18n('sim.worldMap.moveCountry', {
                    n: moved,
                    zone: zoneLabel(z),
                })
            ))
        )
            return;
        if (token !== revision || layer !== 'zones' || lockedNow() || zoneById(zone) !== z) return;
        const before = D.clone(E.regions);
        for (const key of keys) {
            E.regions[key] = z.id;
            styleRegion(key);
        }
        remember(before);
    }

    function renderZoneStats() {
        const box = $('weStats');
        if (!box) return;
        const z = zoneById(zone);
        if (!z) {
            box.textContent = '';
            return;
        }
        window.HemiEconZones?.changed();
        const dc = window.HemiEconZones?.dataCount(z.id);
        const by = new Map(),
            remaining = new Map();
        let total = 0;
        if (S)
            for (const sh of S.preset.district.svgMap.shapes) {
                if (zoneOf(sh.key) !== z.id) {
                    const id = String(ownerOf(sh.key));
                    if (id) remaining.set(id, (remaining.get(id) || 0) + 1);
                    continue;
                }
                total++;
                const r = countryOf(ownerOf(sh.key)),
                    label = r ? name(r) : i18n('sim.worldMap.43');
                by.set(label, (by.get(label) || 0) + 1);
            }
        HemiGameUI.surface(
            box,
            <>
                {S && !lockWhy('economicRegions') && (
                    <div className="wm-row" key={z.id}>
                        <select
                            id="weCountry"
                            aria-label={i18n('sim.worldMap.pickCountry')}
                            style={{ flex: '1 1 130px', minWidth: 0 }}
                            disabled={!remaining.size}
                        >
                            <option value="">{i18n('sim.worldMap.pickCountry')}</option>
                            {snapshot()
                                .filter((r) => remaining.has(r.id))
                                .sort((a, b) => a.name.localeCompare(b.name))
                                .map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {r.name} (+{remaining.get(r.id)})
                                    </option>
                                ))}
                        </select>
                        <button
                            type="button"
                            className="wm-btn"
                            id="weAddCountry"
                            disabled={!remaining.size}
                            onClick={() => addCountry($('weCountry').value, z)}
                        >
                            {i18n('sim.worldMap.addCountry')}
                        </button>
                    </div>
                )}
                <div>
                    <b>{i18n('sim.worldMap.48')}</b> {total}
                    {i18n('sim.worldMap.49')}
                </div>
                <div>
                    <b>{i18n('sim.worldMap.50')}</b>{' '}
                    {total
                        ? [...by]
                              .sort((a, b) => b[1] - a[1])
                              .map(([label, c]) => `${label ?? ''} ${c}`)
                              .join(' · ')
                        : '—'}
                </div>
                <div>
                    <b>{i18n('sim.worldMap.51')}</b>{' '}
                    {dc && dc[0] ? (
                        i18n('sim.ez.cover', { n: dc[0], total: dc[1] })
                    ) : (
                        <>
                            {i18n('sim.worldMap.52')} <span className={'wm-dim'}>{i18n('sim.worldMap.53')}</span>
                        </>
                    )}
                </div>
            </>
        );
    }
    function renderZoneEdit() {
        const box = $('weEdit'),
            z = zoneById(zone),
            zw = lockWhy('economicRegions');
        box.dataset.zone = z ? z.id : '';
        box.dataset.locked = String(!!zw);
        if (!z) {
            HemiGameUI.clearView(box);
            return;
        }
        HemiGameUI.surface(
            box,
            <div className={'we-edit'}>
                <div className={'wm-row'}>
                    <input
                        type={'text'}
                        id={'weName'}
                        defaultValue={z.name}
                        placeholder={i18n('sim.contentDate.11')}
                        aria-label={i18n('sim.worldMap.54')}
                        maxLength={'80'}
                    />
                    <input
                        type={'text'}
                        id={'weAbbr'}
                        defaultValue={z.abbr}
                        placeholder={i18n('sim.main.23')}
                        aria-label={i18n('sim.worldMap.55')}
                        maxLength={'12'}
                    />
                    <input
                        type={'color'}
                        id={'weColor'}
                        defaultValue={String(zoneColor(z) ?? '')}
                        aria-label={i18n('sim.worldMap.56')}
                    />
                </div>
                {'\n        '}
                <textarea
                    id={'weDesc'}
                    rows={'2'}
                    placeholder={i18n('sim.worldMap.57')}
                    aria-label={i18n('sim.worldMap.58')}
                    maxLength={'2000'}
                >
                    {z.desc}
                </textarea>
                {'\n        '}
                <div className={'wm-row'}>
                    <label className={'we-id'}>
                        ID
                        <input
                            type={'text'}
                            id={'weId'}
                            defaultValue={z.id}
                            aria-label={i18n('sim.worldMap.59')}
                            maxLength={'64'}
                        />
                    </label>
                    <span className={'wm-dim'}>{i18n('sim.worldMap.60')}</span>
                </div>
                {'\n        '}
                <div id={'weStats'} className={'we-stats'}></div>
                <div className={'wm-row'}>
                    <button type={'button'} className={'wm-btn we-danger'} id={'weDelete'}>
                        {i18n('sim.worldMap.61')}
                    </button>
                </div>
            </div>
        );
        if (zw) {
            box.querySelectorAll('input,textarea,button').forEach((el) => {
                el.disabled = true;
            });
            renderZoneStats();
            return;
        } // 잠긴 시나리오 — 보기만
        const legend = updateEcon; // 목록 · 통계만 다시 — 입력 중인 칸은 다시 만들지 않는다 (같은 경제권이면 updateEcon이 편집 칸을 건드리지 않음)
        $('weName').oninput = (e) => {
            z.name = e.target.value.slice(0, 80);
            legend();
            if (layer === 'zones') retitle();
            save();
        };
        $('weAbbr').oninput = (e) => {
            z.abbr = e.target.value.slice(0, 12);
            legend();
            save();
        };
        $('weDesc').oninput = (e) => {
            z.desc = e.target.value.slice(0, 2000);
            save();
        };
        $('weColor').oninput = (e) => {
            if (D.color(e.target.value)) {
                z.color = e.target.value;
                if (layer === 'zones') for (const k of keyList) if (zoneOf(k) === z.id) styleRegion(k);
                legend();
            }
        };
        $('weColor').onchange = save;
        $('weId').onchange = (e) => {
            const next = e.target.value.trim();
            if (next === z.id) return;
            if (!D.zoneId(next) || zoneById(next)) {
                e.target.value = z.id;
                HemiUI.alert(i18n('sim.worldMap.62'));
                return;
            }
            for (const k of Object.keys(E.regions)) if (E.regions[k] === z.id) E.regions[k] = next;
            window.HemiEconZones?.renameZone(z.id, next);
            z.id = next;
            zone = next;
            zPast = [];
            zFuture = [];
            renderZoneEdit();
            updateControls();
            save();
            notify('manual', null, 'zones');
        };
        $('weDelete').onclick = async () => {
            const token = revision,
                count = Object.values(E.regions).filter((id) => id === z.id).length;
            if (
                !(await HemiUI.confirm(i18n('sim.worldMap.63', { z: zoneLabel(z), count, z2: z.id }))) ||
                token !== revision
            )
                return;
            const keys = Object.keys(E.regions).filter((k) => E.regions[k] === z.id);
            for (const k of keys) delete E.regions[k];
            E.zones = E.zones.filter((x) => x !== z);
            window.HemiEconZones?.removeZone(z.id);
            zone = '';
            zPast = [];
            zFuture = [];
            if (layer === 'zones') keys.forEach(styleRegion);
            renderZoneEdit();
            updateControls();
            save();
            notify('manual', keys, 'zones');
        };
        renderZoneStats();
    }
    function retitle() {
        for (const k of keyList) if (zoneOf(k) === zone) styleRegion(k);
    }
    function renderFound() {
        const q = $('weSearch').value.trim().toLowerCase(),
            free = $('weOnlyFree').checked,
            box = $('weFound');
        if (!S || (!q && !free)) {
            HemiGameUI.clearView(box);
            return;
        }
        const hits = S.preset.district.svgMap.shapes.filter(
            (sh) =>
                (!free || !zoneById(zoneOf(sh.key))) &&
                (!q || regionName(sh.key).toLowerCase().includes(q) || sh.key.toLowerCase().includes(q))
        );
        HemiGameUI.surface(
            box,
            hits.length ? (
                <>
                    <div className={'we-found'}>
                        {hits.slice(0, 60).map((sh) => {
                            const z = zoneById(zoneOf(sh.key));
                            return (
                                <button
                                    type={'button'}
                                    className={'wm-country ' + (sh.key === selected ? 'on' : '')}
                                    data-we-find={sh.key}
                                >
                                    <i style={{ background: String((z ? zoneColor(z) : '#35404b') ?? '') }}></i>
                                    <span>{regionName(sh.key)}</span>
                                    <b>{z ? String(zoneLabel(z) ?? '') : i18n('sim.worldMap.43')}</b>
                                </button>
                            );
                        })}
                    </div>
                    {hits.length > 60 ? (
                        <p className={'wm-dim'}>{i18n('sim.worldMap.64', { count: hits.length })}</p>
                    ) : (
                        ''
                    )}
                </>
            ) : (
                <p className={'wm-dim'}>{i18n('sim.worldMap.65')}</p>
            )
        );
        box.querySelectorAll('[data-we-find]').forEach(
            (b) =>
                (b.onclick = () => {
                    const key = b.dataset.weFind,
                        previous = selected;
                    selected = key;
                    styleRegion(previous);
                    styleRegion(key);
                    const node = nodes.get(key);
                    if (node && camera && !node.hasAttribute('transform')) {
                        try {
                            const bb = node.getBBox();
                            camera.x = bb.x + bb.width / 2;
                            camera.y = bb.y + bb.height / 2;
                            setView();
                        } catch (e) {
                            /* 보이지 않는 동안에는 위치를 알 수 없다 */
                        }
                    }
                    updateControls();
                })
        );
    }
    function setLayer(next) {
        if (layer === next) return;
        if (stroke) finish();
        const was = board();
        layer = next;
        styleAll();
        was?.show(false);
        board()?.show(true);
        V?.refresh();
    }
    /** 구역의 색과 설명. 설명은 SVG 도형이 있을 때만 만든다 */
    function look(key) {
        if (geoActive()) {
            const v = provinceAt(key);
            return [geoFill(v), () => geoTitle(key, v)];
        }
        if (layer === 'zones') {
            const z = zoneById(zoneOf(key));
            return [
                z ? zoneColor(z) : '#35404b',
                () => `${regionName(key)} · ${z ? zoneLabel(z) : i18n('sim.worldMap.43')}`,
            ];
        }
        const r = countryOf(ownerOf(key)),
            over = board();
        if (over)
            return [over.fill(key) || (r ? colorOf(r.id) : '#35404b'), () => `${regionName(key)} · ${over.label(key)}`];
        return [
            r ? colorOf(r.id) : '#35404b',
            () => `${regionName(key)} · ${r ? name(r) : i18n('sim.worldMap.43')}`,
        ];
    }
    function styleRegion(key) {
        const i = index.get(key);
        if (i === undefined) return;
        const [fill, text] = look(key);
        V?.paint(i, fill, ownerOf(key), layer === 'zones' ? zoneOf(key) : '');
        if (virtual && key === selected && !nodes.has(key)) return make(key);
        const node = nodes.get(key);
        if (!node) return;
        if (virtual && key !== selected && key !== hovered && node !== document.activeElement) {
            node.remove();
            nodes.delete(key);
            return;
        }
        node.classList.toggle('wm-selected', selected === key);
        node.setAttribute('fill', fill);
        // 말풍선을 직접 그리는 화면에서는 브라우저의 기본 말풍선이 겹치지 않게 이름만 적는다
        const quiet = !!board()?.quiet;
        node.querySelector('title').textContent = quiet ? '' : text();
        if (quiet) node.setAttribute('aria-label', text());
        else node.removeAttribute('aria-label');
    }
    const styleAll = () => bulk(() => keyList.forEach(styleRegion));
    const shapeOf = (sh) => {
        const n = document.createElementNS(NS, sh.tag);
        for (const [k, v] of Object.entries(sh.attrs)) n.setAttribute(k, v);
        n.setAttribute('fill-rule', sh.attrs['fill-rule'] || 'evenodd');
        n.setAttribute('vector-effect', 'non-scaling-stroke');
        return n;
    };
    /** 구역의 SVG 도형을 지도에 넣는다 */
    function make(key) {
        const n = shapeOf(S.preset.district.svgMap.shapes[index.get(key)]);
        n.dataset.wmKey = key;
        n.setAttribute('tabindex', '0');
        n.setAttribute('role', 'button');
        n.appendChild(document.createElementNS(NS, 'title'));
        if (virtual) svg.prepend(n);
        else svg.appendChild(n);
        nodes.set(key, n);
        styleRegion(key);
        return n;
    }
    /** 도형이 많은 지도에서 가리키는 구역만 도형으로 둔다 */
    function hover(key) {
        if (key === hovered) return;
        const was = hovered;
        hovered = key;
        if (virtual) {
            if (was) styleRegion(was);
            if (key && !nodes.has(key)) make(key);
        }
    }
    /** 가리킨 곳의 구역. 도형이 없거나 지도가 기울어 있으면 엔진에 묻는다 */
    function keyAt(e, under = e.target) {
        const k = under?.closest?.('[data-wm-key]')?.dataset.wmKey;
        if (k || under !== svg || !(virtual || V?.tilted)) return k;
        return keyList[V.pick(e.clientX, e.clientY)];
    }
    const nodeAt = (e) => {
        const k = e.target === svg ? keyAt(e) : '';
        return k ? nodes.get(k) || make(k) : e.target;
    };
    /** 그리는 방식이 바뀌었을 때 SVG 도형만 다시 만든다. 지도 · 카메라 · 고른 것은 그대로다 */
    function build() {
        nodes.forEach((n) => n.remove());
        nodes.clear();
        hovered = '';
        virtual = !!S && keyList.length > MANY && !!V?.drawing;
        if (!S) return;
        if (!virtual) {
            const first = svg.firstChild;
            bulk(() => keyList.forEach(make));
            // 다른 화면이 얹은 레이어는 도형 위에 둔다
            if (first) while (svg.firstChild !== nodes.get(keyList[0])) svg.appendChild(svg.firstChild);
        } else styleAll();
    }
    function repaint() {
        styleAll();
        updateControls();
    }
    function setView() {
        if (!S || !camera) return;
        const b = baseBox,
            w = b[2] / camera.zoom,
            h = b[3] / camera.zoom;
        svg.setAttribute('viewBox', `${camera.x - w / 2} ${camera.y - h / 2} ${w} ${h}`);
        $('wmZoom').textContent = Math.round(camera.zoom * 100) + '%';
        V?.camera(camera.x, camera.y, camera.zoom);
        board()?.view();
    }
    function fit() {
        if (!S) return;
        const b = baseBox;
        camera = { x: b[0] + b[2] / 2, y: b[1] + b[3] / 2, zoom: 1 };
        setView();
    }
    function zoom(factor, point) {
        if (!S || !camera) return;
        const old = camera.zoom,
            next = Math.max(0.25, Math.min(32, old * factor));
        if (point) {
            camera.x = point.x + ((camera.x - point.x) * old) / next;
            camera.y = point.y + ((camera.y - point.y) * old) / next;
        }
        camera.zoom = next;
        setView();
    }
    function draw() {
        geoPast = []; geoFuture = []; editedKey = null;
        regionNames.clear();
        const legacy = S?.preset.regions?.regions?.house;
        if (Array.isArray(legacy)) {
            for (const area of legacy) {
                if (area && typeof area.name === 'string' && ['string','number'].includes(typeof area.id))
                    regionNames.set(String(area.id),area.name);
            }
        }
        const capture = stroke?.id ?? pan?.id;
        svg.replaceChildren();
        nodes.clear();
        selected = '';
        pan = null;
        stroke = null;
        svg.classList.remove('wm-panning');
        if (capture != null && svg.hasPointerCapture(capture)) svg.releasePointerCapture(capture);
        baseBox = S ? D.geometry(S.preset).viewBox : null;
        svg.toggleAttribute('hidden', !S);
        $('wmEmpty').hidden = !!S;
        if (!S) {
            camera = null;
            $('wmZoom').textContent = '100%';
        }
        const shapes = S ? S.preset.district.svgMap.shapes : [];
        keyList = shapes.map((sh) => sh.key);
        index = new Map(keyList.map((k, i) => [k, i]));
        V?.load(S ? shapes : null, baseBox || undefined);
        build();
        if (S) fit();
        boards.forEach((b) => b.mount());
        updateControls();
    }
    // 지도 소유권이 실제로 바뀐 뒤 한 번 알린다 — 스크립트(js/scriptmods.js)와 시나리오(js/campaign.js)가 "지도 변경 시" 조건을 다시 본다.
    // source: 'manual'(붓질 · 실행 취소 · 모두 지우기) · 'import'(지도 파일) · 'script'(시나리오 효과). 세이브를 여는 것은 알리지 않는다
    // layer: 'owners'(국가 영토) · 'zones'(경제권) — 경제권 배정이 바뀌어도 같은 알림으로 조건을 다시 본다
    // from: 게임이 바꾼 영토의 옛 주인 { 구역: 나라 } — 선거구 획정이 잃은 땅과 얻은 땅을 가린다
    const notify = (source, keys, changed = 'owners', from = null) =>
        window.dispatchEvent(
            new CustomEvent('hemi-world-map-changed', { detail: { source, keys: keys || null, layer: changed, from } })
        );
    const current = () => (layer === 'zones' ? E.regions : S.owners);
    const diffKeys = (a, b) =>
        [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((k) => (a[k] || '') !== (b[k] || ''));
    function remember(before) {
        const keys = diffKeys(before, current());
        if (!keys.length) return;
        if (layer === 'zones') {
            zPast.push(before);
            if (zPast.length > 30) zPast.shift();
            zFuture = [];
        } else {
            past.push(before);
            if (past.length > 30) past.shift();
            future = [];
        }
        updateControls();
        save();
        notify('manual', keys, layer);
    }
    // 경제권 배정을 시나리오 효과가 바꾸는 경계 — applyOwners와 같은 계약 (전부 검사된 changes만, 한 번에, 수동 실행 취소 기록 비움)
    function applyZones(changes, source = 'script') {
        if (!S || !Array.isArray(changes)) return 0;
        const known = new Set(S.preset.district.svgMap.shapes.map((sh) => sh.key));
        const keys = HemiElection.territory.transfer(E.regions, known, changes, zoneById);
        if (!keys.length) return 0;
        if (stroke && layer === 'zones') {
            const id = stroke.id;
            stroke = null;
            if (svg.hasPointerCapture(id)) svg.releasePointerCapture(id);
        }
        zPast = [];
        zFuture = [];
        if (layer === 'zones') keys.forEach(styleRegion);
        updateControls();
        save();
        notify(source, keys, 'zones');
        return keys.length;
    }
    // 시나리오 효과가 소유권을 바꾸는 경계 — changes: [{ key, to }] ('' = 미배정). 부르는 쪽(js/world-rules.js planTransfer)이 구역 · 국가를 모두 검사한 뒤에만 부른다.
    // 한 번에 적용하고, 하던 붓질을 정리하고, 수동 실행 취소 기록을 비운다 (실행 취소로 이벤트 결과만 되돌리고 완료 기록이 남는 일을 막는다). 보던 위치 · 확대는 그대로
    function applyOwners(changes, source = 'script') {
        if (!S || !Array.isArray(changes)) return 0;
        const known = new Set(S.preset.district.svgMap.shapes.map((sh) => sh.key));
        const was = Object.fromEntries(changes.map((c) => [c?.key, ownerOf(c?.key)])),
            keys = HemiElection.territory.transfer(S.owners, known, changes);
        if (!keys.length) return 0;
        if (stroke && layer === 'owners') {
            const id = stroke.id;
            stroke = null;
            if (svg.hasPointerCapture(id)) svg.releasePointerCapture(id);
        }
        past = [];
        future = [];
        keys.forEach(styleRegion);
        updateControls();
        save();
        notify(source, keys, 'owners', was);
        return keys.length;
    }
    // 공간 엔진(js/geography-bridge.js)이 지도 자료를 고치는 경계. 권역 · 주 · 지형은 이 지도의 provinceGeography가 원본이다
    function applyProvinces(rows) {
        if (!S || !rows.length) return;
        const extra = (S.extra ??= {}),
            records = (extra.provinceGeography ??= Object.create(null));
        for (const [key, patch] of rows) {
            const value = D.province({ ...provinceAt(key), ...patch });
            Object.defineProperty(records, key, { value, enumerable: true, configurable: true, writable: true });
        }
        geoPast = [];
        geoFuture = [];
        editedKey = null;
        rows.forEach(([key]) => styleRegion(key));
        updateControls();
        save();
    }
    // 프로빈스를 나누거나 합친 뒤의 새 도형과 소속 표 전체. 없어진 구역의 소속 · 이름은 함께 지우고, 보던 자리와 확대는 그대로 둔다
    function applyShapes({ shapes, names, owners, zones, areas }) {
        if (!S) return;
        const district = S.preset.district,
            keys = new Set(shapes.map((sh) => sh.key)),
            only = (t) =>
                Object.assign(Object.create(null), Object.fromEntries(Object.entries(t).filter(([k, v]) => keys.has(k) && v)));
        district.svgMap = { ...district.svgMap, shapes };
        district.names = { ...district.names, house: { ...only(names) } };
        S.owners = only(owners);
        E.regions = only(zones);
        if (S.preset.regions?.districtRegionMap?.house)
            S.preset.regions.districtRegionMap.house = { ...only(areas) };
        past = [];
        future = [];
        zPast = [];
        zFuture = [];
        const view = camera && { ...camera },
            kept = selected;
        draw();
        if (view) {
            camera = view;
            setView();
        }
        if (keys.has(kept)) {
            selected = kept;
            styleRegion(kept);
        }
        updateControls();
        save();
        notify('script', null, 'shapes');
    }
    // 스크립트 판정에 쓰는 지금 지도 상태 (지도가 없으면 keys: null)
    function context() {
        const rowIds = new Set(rows().map((r) => String(r.id)));
        const zones = new Set(E.zones.map((z) => z.id)),
            zoneName = (id) => {
                const z = zoneById(id);
                return z ? zoneLabel(z) : id;
            };
        if (!S) return { keys: null, owners: {}, rowIds, regionName: (k) => k, zones, zoneOf: {}, zoneName };
        return {
            keys: new Set(S.preset.district.svgMap.shapes.map((sh) => sh.key)),
            owners: S.owners,
            rowIds,
            regionName,
            zones,
            zoneOf: E.regions,
            zoneName,
        };
    }
    function paint(key) {
        const previous = selected;
        selected = key;
        styleRegion(previous);
        if (geoActive() || lockedNow()) {
            styleRegion(key);
            return;
        } // 잠긴 시나리오에서는 어떤 도구든 구역 확인만 (버튼 · 드래그 · 키보드 모두 이 자리를 지난다)
        if (layer === 'zones') {
            if (tool !== 'inspect' && S && (tool === 'erase' || zoneById(zone))) {
                if (tool === 'erase') delete E.regions[key];
                else E.regions[key] = zone;
            }
        } else if (tool !== 'inspect' && S && (tool === 'erase' || countryOf(country))) {
            HemiElection.territory.transfer(S.owners, new Set([key]), [{ key, to: tool === 'erase' ? '' : country }]);
        }
        styleRegion(key);
    }
    svg.addEventListener('pointerdown', (e) => {
        if (!S || e.button > 1) return;
        const key = keyAt(e);
        const war = board() && e.button === 0;
        if (war && board().grab?.(e, key)) return;
        if (e.button === 1 || !key || war) {
            e.preventDefault();
            pan = {
                id: e.pointerId,
                x: e.clientX,
                y: e.clientY,
                cx: camera.x,
                cy: camera.y,
                scale: svg.getScreenCTM().a,
                hit: war ? nodeAt(e) : null,
            };
            svg.setPointerCapture(e.pointerId);
            svg.classList.add('wm-panning');
        } else {
            e.preventDefault();
            stroke = { id: e.pointerId, before: D.clone(current()) };
            paint(key);
            svg.setPointerCapture(e.pointerId);
            updateControls();
        }
    });
    svg.addEventListener('pointermove', (e) => {
        if (pan?.id === e.pointerId) {
            camera.x = pan.cx - (e.clientX - pan.x) / pan.scale;
            camera.y = pan.cy - (e.clientY - pan.y) / pan.scale;
            setView();
        } else if (stroke?.id === e.pointerId && tool !== 'inspect') {
            const under = document.elementFromPoint(e.clientX, e.clientY),
                k = under && svg.contains(under) ? keyAt(e, under) : '';
            if (k) paint(k);
        } else if (!stroke) {
            const k = keyAt(e) || '';
            hover(k);
            board()?.hover?.(k, e);
        }
    });
    svg.addEventListener('pointerleave', (e) => {
        hover('');
        board()?.hover?.('', e);
    });
    function finish(e) {
        // 전쟁 레이어에서는 끌면 지도가 움직이고, 제자리에서 떼면 고른다
        if (e?.type === 'pointerup' && pan?.hit && pan.id === e.pointerId && Math.hypot(e.clientX - pan.x, e.clientY - pan.y) < 5)
            board()?.pick(pan.hit, e);
        if (stroke && (!e || e.pointerId === stroke.id)) {
            const before = stroke.before;
            stroke = null;
            if (S) remember(before);
        }
        if (!e || pan?.id === e.pointerId) {
            pan = null;
            svg.classList.remove('wm-panning');
        }
        if (e && svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
        updateControls();
    }
    svg.addEventListener('pointerup', finish);
    svg.addEventListener('pointercancel', finish);
    svg.addEventListener('lostpointercapture', finish);
    window.addEventListener('blur', () => finish());
    svg.addEventListener('auxclick', (e) => {
        if (e.button === 1) e.preventDefault();
    });
    svg.addEventListener('click', (e) => {
        if (e.detail !== 0) return;
        const key = keyAt(e);
        if (board()) return board().pick(nodeAt(e), e);
        if (key && S) {
            const before = D.clone(current());
            paint(key);
            remember(before);
            updateControls();
        }
    });
    svg.addEventListener(
        'wheel',
        (e) => {
            if (!S) return;
            e.preventDefault();
            if (pan || stroke) return;
            const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
            zoom(Math.exp(-e.deltaY * (e.deltaMode === 1 ? 16 : 1) * 0.0015), point);
        },
        { passive: false }
    );
    svg.addEventListener('keydown', (e) => {
        if (!S || e.ctrlKey || e.metaKey || e.altKey) return;
        let key = e.target.closest('[data-wm-key]')?.dataset.wmKey;
        // 도형이 많은 지도에는 구역마다 초점을 둘 수 없어, 지도에 초점이 있으면 화면 한가운데의 구역을 고른다
        if (!key && e.target === svg && (virtual || V?.tilted)) {
            const b = svg.getBoundingClientRect();
            key = keyList[V.pick(b.left + b.width / 2, b.top + b.height / 2)];
        }
        if ((e.key === 'Enter' || e.key === ' ') && key) {
            e.preventDefault();
            const target = nodes.get(key) || make(key);
            if (board()) return e.shiftKey ? board().order(target, e) : board().pick(target, e);
            const before = D.clone(current());
            paint(key);
            remember(before);
            updateControls();
        } else if (['+', '=', '-', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
            e.preventDefault();
            if (e.key === '0') fit();
            else if (e.key === '+' || e.key === '=') zoom(1.25);
            else if (e.key === '-') zoom(0.8);
            else {
                const b = baseBox;
                camera.x +=
                    (((e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0) * b[2]) / camera.zoom) * 0.1;
                camera.y += (((e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0) * b[3]) / camera.zoom) * 0.1;
                setView();
            }
        }
    });
    svg.addEventListener('contextmenu', (e) => {
        if (!board()) return;
        e.preventDefault();
        board().order(nodeAt(e), e);
    });
    $('wmZoomIn').onclick = () => zoom(1.25);
    $('wmZoomOut').onclick = () => zoom(0.8);
    $('wmFit').onclick = fit;
    // 지도 전체 화면 — 게임 창 안을 지도로 채운다. Esc로 돌아간다
    function full(on) {
        panel.querySelector('.wm-board').classList.toggle('gr-full', on);
        $('wmFull').setAttribute('aria-pressed', String(on));
        $('wmFull').textContent = i18n(on ? 'pv.cartography.fullEnd' : 'pv.cartography.full');
    }
    const isFull = () => panel.querySelector('.wm-board').classList.contains('gr-full');
    $('wmFull').onclick = () => full(!isFull());
    window.addEventListener(
        'keydown',
        (e) => {
            if (e.key !== 'Escape' || !isFull()) return;
            e.preventDefault();
            e.stopPropagation();
            full(false);
            $('wmFull').focus();
        },
        true
    );
    $('wmCountry').onchange = (e) => {
        country = e.target.value;
        updateControls();
    };
    // 고르는 동안에는 목록을 다시 만들지 않고 색만 바꾼다 (열려 있는 색 창이 붙은 칸이 사라지지 않게)
    function tint(id, hex) {
        if (lockWhy('worldMap') || !countryOf(id) || !D.color(hex)) return;
        C[id] = hex;
        if (layer === 'owners') for (const k of keyList) if (ownerOf(k) === id) styleRegion(k);
        const sw = [...$('wmLegend').querySelectorAll('[data-wm-tint]')].find((i) => i.dataset.wmTint === id);
        if (sw) {
            if (sw.value !== hex) sw.value = hex;
            sw.previousElementSibling.style.background = hex;
        }
        if (id === country) {
            if ($('wmColor').value !== hex) $('wmColor').value = hex;
            $('wmColorReset').disabled = false;
        }
    }
    $('wmColor').oninput = (e) => tint(country, e.target.value);
    $('wmColor').onchange = save;
    $('wmColorReset').onclick = () => {
        if (lockWhy('worldMap') || !C[country]) return;
        delete C[country];
        repaint();
        save();
    };
    $('wmUndo').onclick = () => {
        if (!S || !past.length || lockWhy('worldMap')) return;
        const was = D.clone(S.owners);
        future.push(was);
        S.owners = Object.assign(Object.create(null), past.pop());
        repaint();
        save();
        notify('manual', diffKeys(was, S.owners));
    };
    $('wmRedo').onclick = () => {
        if (!S || !future.length || lockWhy('worldMap')) return;
        const was = D.clone(S.owners);
        past.push(was);
        S.owners = Object.assign(Object.create(null), future.pop());
        repaint();
        save();
        notify('manual', diffKeys(was, S.owners));
    };
    $('wmClear').onclick = async () => {
        if (!S || lockWhy('worldMap')) return;
        const token = revision;
        if (!(await HemiUI.confirm(i18n('sim.worldMap.66'))) || token !== revision) return;
        const before = D.clone(S.owners),
            was = layer;
        S.owners = Object.create(null);
        layer = 'owners';
        remember(before);
        layer = was;
        repaint();
    };
    $('wmRanking').onclick = () => switchSubTab('world', 'ranking');
    // 경제권 화면의 조작
    $('weAdd').onclick = () => {
        if (lockWhy('economicRegions')) return;
        const text = $('weNewName').value.trim();
        if (!text) {
            $('weNewName').focus();
            return;
        }
        // ID는 이름이 영문이면 이름에서, 아니면 zone1 · zone2 … (나중에 고칠 수 있다)
        let base = text
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, '_')
                .replace(/^_+|_+$/g, '')
                .slice(0, 40),
            id = base,
            n = 1;
        if (!base) {
            do {
                id = 'zone' + n++;
            } while (zoneById(id));
        } else while (zoneById(id)) id = `${base}_${++n}`;
        E.zones.push({
            id,
            name: text.slice(0, 80),
            abbr: '',
            color: palette[E.zones.length % palette.length],
            desc: '',
        });
        zone = id;
        tool = 'paint';
        $('weNewName').value = '';
        renderZoneEdit();
        updateControls();
        save();
        notify('manual', null, 'zones');
    };
    $('weNewName').onkeydown = (e) => {
        if (e.key === 'Enter') {
            e.preventDefault();
            $('weAdd').click();
        }
    };
    $('weUndo').onclick = () => {
        if (!S || !zPast.length || lockWhy('economicRegions')) return;
        const was = D.clone(E.regions);
        zFuture.push(was);
        E.regions = Object.assign(Object.create(null), zPast.pop());
        repaint();
        save();
        notify('manual', diffKeys(was, E.regions), 'zones');
    };
    $('weRedo').onclick = () => {
        if (!S || !zFuture.length || lockWhy('economicRegions')) return;
        const was = D.clone(E.regions);
        zPast.push(was);
        E.regions = Object.assign(Object.create(null), zFuture.pop());
        repaint();
        save();
        notify('manual', diffKeys(was, E.regions), 'zones');
    };
    $('weClear').onclick = async () => {
        if (!S || lockWhy('economicRegions')) return;
        const token = revision;
        if (!(await HemiUI.confirm(i18n('sim.worldMap.67'))) || token !== revision) return;
        const before = D.clone(E.regions),
            was = layer;
        E.regions = Object.create(null);
        layer = 'zones';
        remember(before);
        layer = was;
        repaint();
    };
    $('weSearch').oninput = renderFound;
    $('weOnlyFree').onchange = renderFound;
    $('wmAddCountry').onclick = () => {
        if (lockWhy('worldMap')) return;
        const text = $('wmNewName').value.trim();
        if (!text) {
            $('wmNewName').focus();
            return;
        }
        const row = {
            id: 'wm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7),
            name: text,
            flag: '🏳',
            bloc: '',
            ideo: '',
            score: 0,
            prevRank: null,
            self: false,
        };
        rows().push(row);
        country = row.id;
        $('wmNewName').value = '';
        updateControls();
        save();
    };
    /** 들여온 나라를 게임의 나라에 맞추고, 바뀐 ID 표를 돌려준다 */
    function mergeCountries(data) {
        const mapping = new Map(),
            existing = rows().slice(),
            used = new Set();
        for (const r of data.countries) {
            let found =
                rows().find((x) => String(x.id) === r.id) ||
                existing.find((x) => !used.has(String(x.id)) && name(x) === r.name);
            // "Self" is the exporter/player relationship, not a country identity.
            // A German player's territory must not become Japanese when imported by a Japanese player.
            if (!found && r.self && (!r.name || r.name === '우리나라'))
                found = existing.find((x) => x.self && !used.has(String(x.id)));
            if (!found) {
                found = { ...r, self: false, bloc: '', ideo: '', score: 0, prevRank: null };
                rows().push(found);
            }
            mapping.set(r.id, String(found.id));
            used.add(String(found.id));
        }
        data.owners = Object.assign(
            Object.create(null),
            Object.fromEntries(Object.entries(data.owners).map(([k, id]) => [k, mapping.get(id) || id]))
        );
        for (const [id, c] of Object.entries(chosenColors(data.colors, data.countries))) C[mapping.get(id) || id] = c;
        const kept = D.countryExtras(data.countries, (id) => mapping.get(id) || id);
        if (Object.keys(kept).length) data.kept = kept;
        data.countries = snapshot();
        return mapping;
    }
    // 지도 파일에 경제권이 들어 있으면 그것으로, 없으면 경제권 목록은 두고 배정만 비운다 — 새 지도의 구역에 옛 배정을 조용히 붙이지 않는다
    function importData(preset) {
        const next = D.read(preset);
        loadRequest++;
        const renamed = mergeCountries(next);
        E = next.economic || D.economic({ zones: E.zones });
        delete next.economic;
        S = next;
        window.HemiGeography?.imported(renamed);
        revision++;
        past = [];
        future = [];
        zPast = [];
        zFuture = [];
        $('weEdit').dataset.zone = '';
        draw();
        save();
        notify('import');
        return true;
    }
    let wmCancel = null; // 가져오는 중이면 단추가 취소가 된다
    $('wmOpen').onclick = () => (wmCancel ? wmCancel() : $('wmFile').click());
    $('wmFile').onchange = async (e) => {
        const files = [...e.target.files],
            file = files.find((f) => !/\.(dbf|prj|cpg|shx)$/i.test(f.name)) || files[0],
            token = revision,
            request = ++loadRequest;
        e.target.value = '';
        if (!file) return;
        if (lockWhy('worldMap')) {
            HemiUI.alert(lockWhy('worldMap'));
            return;
        }
        try {
            const rgb = /\.(png|bmp|webp|jpe?g|tiff?)$/i.test(file.name);
            let now = null;
            if (S) {
                window.HemiGeography?.store();
                now = D.write({ ...S, colors: allColors() }, snapshot(), E);
            }
            const got = await HemiMapImport.gather(files, now, (share, cancel) => {
                wmCancel = cancel;
                $('wmOpen').textContent = i18n('maker.worldforge.importBusy', { n: Math.round(share * 100) });
            }).finally(() => {
                wmCancel = null;
                $('wmOpen').textContent = i18n('sim.worldMap.8');
            });
            if (!got) return;
            const preset = got.preset;
            D.read(preset);
            if (token !== revision || request !== loadRequest) return;
            if (S && !(await HemiUI.confirm(i18n('sim.worldMap.68')))) return;
            if (token !== revision || request !== loadRequest) return;
            if (lockWhy('worldMap')) return;
            importData(preset);
            geoMode = rgb ? 'terrain' : 'territory';
            $('wmView').value = geoMode;
            repaint();
            show();
            if (got.notes.length) HemiUI.alert(got.notes.join('\n'));
        } catch (err) {
            if (token === revision && request === loadRequest)
                HemiUI.alert(i18n('sim.worldMap.69') + ' ' + err.message);
        }
    };
    $('wmExport').onclick = async () => {
        if (!S) return;
        window.HemiGeography?.store();
        const out = D.write({ ...S, colors: allColors() }, snapshot(), E);
        const blob = await HemiFile.encode(out),
            a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = String(out.meta?.name || 'world-map').replace(/[\\/:*?"<>|]/g, '_') + '.hemimap';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    };
    function show() {
        disp.style.display = '';
        switchDispTab('worldmap');
    }
    const origSub = window.switchSubTab;
    window.switchSubTab = function (main, sub) {
        const r = origSub.apply(this, arguments);
        if (main === 'world' && sub === 'worldmap') {
            setLayer('owners');
            repaint();
            show();
        } else if (main === 'world' && sub === 'econblocs') {
            setLayer('zones');
            repaint();
            show();
        } else if (main === 'world' && boards.has(sub)) {
            setLayer(sub);
            repaint();
            show();
        }
        return r;
    };
    const origDisp = window.switchDispTab;
    window.switchDispTab = function (id) {
        const r = origDisp.apply(this, arguments);
        if (id === 'worldmap') repaint();
        else full(false);
        return r;
    };
    const origGet = window.getAppState;
    window.getAppState = function () {
        const state = origGet.apply(this, arguments);
        if (S) window.HemiGeography?.store();
        if (S) state.worldMap = D.clone({ ...S, colors: allColors(), countries: snapshot() });
        if (S || Object.keys(C).length) state.worldColors = { ...C };
        if (E.zones.length) state.economicRegions = D.clone(E);
        return state;
    };
    const origSet = window.setAppState;
    window.setAppState = function (state) {
        const r = origSet.apply(this, arguments);
        revision++;
        loadRequest++;
        past = [];
        future = [];
        try {
            S = D.normalize(state?.worldMap);
        } catch (e) {
            S = null;
        }
        const wc = state?.worldColors;
        C =
            wc && typeof wc === 'object'
                ? Object.assign(
                      Object.create(null),
                      Object.fromEntries(Object.entries(wc).filter(([, hex]) => D.color(hex)))
                  )
                : S
                  ? chosenColors(S.colors, S.countries.length ? S.countries : rows())
                  : Object.create(null);
        // 경제권은 세계지도와 다른 칸(economicRegions) — 예전 세이브에는 없다. 지금 지도에 없는 구역의 배정은 버린다
        E = D.economic(
            state?.economicRegions,
            S ? new Set(S.preset.district.svgMap.shapes.map((sh) => sh.key)) : new Set()
        );
        zone = '';
        zPast = [];
        zFuture = [];
        $('weEdit').dataset.zone = '';
        draw();
        return r;
    };
    // 시나리오가 붙거나 바뀌면 잠금 표시를 다시 맞춘다
    window.addEventListener('hemi-campaign-changed', () => setTimeout(updateControls, 0));
    window.HemiWorldMap = {
        get state() {
            return S;
        },
        colorOf,
        get economic() {
            return E;
        },
        get layer() {
            return layer;
        },
        importData,
        show,
        fit,
        applyOwners,
        applyZones,
        applyProvinces,
        applyShapes,
        province: provinceAt,
        // 붓으로 칠하는 중 — 끝나야 한 번의 변경으로 본다
        get busy() {
            return !!stroke;
        },
        context,
        zoneStats: renderZoneStats,
        // 레이어 붙이기 — fill(구역) · label(구역) · pick(요소, 이벤트) · order(요소, 이벤트) · mount() · view() · show(보임)
        attach(next, id = 'war') {
            boards.set(id, next);
            next.mount();
            updateControls();
        },
        svg,
        /** 구역의 SVG 도형. 지도에 없으면 같은 모양을 새로 만들어 준다 (모양을 베껴 덮을 때 쓴다) */
        node: (key) => nodes.get(key) || (index.has(key) ? shapeOf(S.preset.district.svgMap.shapes[index.get(key)]) : null),
        get keys() {
            return keyList;
        },
        indexOf: (key) => index.get(key) ?? -1,
        get camera() {
            return camera && { ...camera };
        },
        get box() {
            return baseBox;
        },
        ready: () => V?.ready() ?? Promise.resolve(),
        bulk,
        restyle(keys) {
            if (board()) bulk(() => [...(keys || keyList)].forEach(styleRegion));
        },
        // 화면의 1픽셀이 지도에서 차지하는 길이
        get pixel() {
            const w = svg.clientWidth, h = svg.clientHeight, v = svg.viewBox.baseVal;
            return w && h && v ? Math.max(v.width / w, v.height / h) : 1;
        },
        center(x, y, zoomTo) {
            if (!camera) return;
            Object.assign(camera, { x, y }, zoomTo ? { zoom: zoomTo } : {});
            setView();
        },
        save,
    };
    V?.mount({ viewport: $('wmViewport'), svg, rebuild: () => { build(); boards.forEach((b) => b.mount()); }, zones: () => layer === 'zones' });
    draw();
})();
