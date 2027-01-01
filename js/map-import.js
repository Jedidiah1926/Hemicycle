// Generated from frontend/shared/map-import.ts by npm run build.
// Local polygon imports. Only paths and explicitly supported attributes cross into the game.
(function (root) {
    // 첫 줄은 늘 같은 안내, 둘째 줄은 무엇이 어디서 잘못됐는지 (why: compat.map.<code>)
    const fail = (why = false, values) => {
        throw Error(i18n(why === true ? 'map.import.limit' : 'map.import.invalid') + (typeof why === 'string' ? '\n' + i18n('compat.map.' + why, values) : ''));
    };
    const row = (v) => v && typeof v === 'object' && !Array.isArray(v) ? v : fail();
    const list = (v) => Array.isArray(v) && v.length ? v : fail();
    function point(v) {
        const [x, y] = list(v);
        return typeof x === 'number' && typeof y === 'number' && Number.isFinite(x) && Number.isFinite(y) ? [x, y] : fail('badPoint', { value: JSON.stringify(v)?.slice(0, 60) ?? '?' });
    }
    const text = (s) => typeof s === 'string' || typeof s === 'number' ? String(s).trim().slice(0, 100) : '';
    function preset(name, width, height) {
        const house = Object.create(null);
        const shapes = [];
        const provinceGeography = Object.create(null);
        return { format: 'hemicycle-districts', version: 1, meta: { name }, district: { mapMode: 'svg', names: { house },
                svgMap: { viewBox: '0 0 ' + width + ' ' + height, shapes } }, worldMap: { version: 1, provinceGeography } };
    }
    function vector(name, features) {
        let west = Infinity, east = -Infinity, south = Infinity, north = -Infinity;
        if (features.length > 10000)
            fail(true);
        for (const [i, f] of features.entries())
            for (const ring of f.rings) {
                const end = ring[ring.length - 1];
                const where = { n: i + 1, name: text(f.props.name ?? f.props.NAME ?? f.id) || '?' };
                if (ring.length < 4)
                    fail('shortRing', where);
                if (ring[0][0] !== end[0] || ring[0][1] !== end[1])
                    fail('openRing', where);
                for (const [x, y] of ring) {
                    west = Math.min(west, x);
                    east = Math.max(east, x);
                    south = Math.min(south, y);
                    north = Math.max(north, y);
                }
            }
        const w = east - west, h = north - south, scale = 2000 / Math.max(w, h);
        if (!(w > 0 && h > 0 && scale > 0 && Number.isFinite(scale)))
            fail('flat');
        const out = preset(name, w * scale, h * scale);
        const project = (x) => Math.round(x * scale * 10000) / 10000;
        const names = out.district.names.house;
        for (const [i, { id, props: p, rings }] of features.entries()) {
            const code = text(id ?? p.id ?? p.ISO_A3 ?? p.ADM0_A3);
            const base = 'gis_' + (/^[a-zA-Z0-9_-]+$/.test(code) ? code : i + 1);
            let key = base;
            if (Object.hasOwn(names, key))
                key = base + '_' + (i + 1);
            while (Object.hasOwn(names, key))
                key += '_';
            names[key] = text(p.name ?? p.NAME ?? p.NAME_EN ?? p.ADMIN) || code || key;
            const d = rings.map(r => 'M' + r.slice(0, -1).map(([x, y]) => project(x - west) + ' ' + project(north - y)).join('L') + 'Z').join('');
            out.district.svgMap.shapes.push({ key, tag: 'path', attrs: { d, 'fill-rule': 'evenodd' } });
            out.worldMap.provinceGeography[key] = { region: text(p.region ?? p.REGION_UN), state: text(p.state ?? p.NAME_1),
                terrain: text(p.terrain), terrainColor: text(p.terrainColor ?? p.fill), elevation: typeof p.elevation === 'number' ? p.elevation : null };
        }
        return out;
    }
    function json(name, input) {
        const data = row(input), topo = data.type === 'Topology';
        const features = [];
        let budget = 500000;
        const transform = topo && data.transform ? row(data.transform) : null;
        const [sx, sy] = transform ? point(transform.scale) : [1, 1];
        const [tx, ty] = transform ? point(transform.translate) : [0, 0];
        function ring(v) {
            const indices = list(v);
            if (!topo) {
                if ((budget -= indices.length) < 0)
                    fail(true);
                return indices.map(point);
            }
            const points = [];
            for (const id of indices) {
                const arcs = list(data.arcs);
                if (typeof id !== 'number' || !Number.isSafeInteger(id) || !arcs[id < 0 ? -id - 1 : id])
                    return fail('noArc', { id: String(id).slice(0, 20) });
                const arc = list(arcs[id < 0 ? -id - 1 : id]);
                if ((budget -= arc.length) < 0)
                    fail(true);
                let x = 0, y = 0;
                const decoded = arc.map((p) => {
                    const [a, b] = point(p);
                    if (!transform)
                        return [a, b];
                    x += a;
                    y += b;
                    return [(x * sx) + tx, (y * sy) + ty];
                });
                if (id < 0)
                    decoded.reverse();
                if (points.length) {
                    const last = points.pop();
                    if (last[0] !== decoded[0][0] || last[1] !== decoded[0][1])
                        fail();
                }
                for (const p of decoded)
                    points.push(p);
            }
            return points;
        }
        function visit(raw, depth = 0) {
            if (depth > 12)
                fail();
            const f = row(raw);
            if (f.type === 'FeatureCollection' || f.type === 'GeometryCollection') {
                for (const child of list(f.type === 'FeatureCollection' ? f.features : f.geometries))
                    visit(child, depth + 1);
                return;
            }
            const g = f.type === 'Feature' ? row(f.geometry) : f;
            if (g.type !== 'Polygon' && g.type !== 'MultiPolygon')
                fail('notPolygon', { type: String(g.type ?? data.format ?? '?').slice(0, 40) });
            const coords = list(topo ? g.arcs : g.coordinates);
            const rings = g.type === 'Polygon' ? coords.map(ring) : coords.flatMap(poly => list(poly).map(ring));
            features.push({ id: f.id, props: f.properties ? row(f.properties) : {}, rings });
        }
        if (topo) {
            // Atlases often bundle land outlines with subdivisions. Never draw a second
            // overlapping land layer on top of the selectable provinces.
            let chosen, best = 0;
            for (const obj of Object.values(row(data.objects))) {
                const layer = row(obj);
                const parts = Array.isArray(layer.geometries) ? layer.geometries : [layer];
                const count = parts.filter(g => g?.type === 'Polygon' || g?.type === 'MultiPolygon').length;
                if (count > best) {
                    chosen = obj;
                    best = count;
                }
            }
            visit(chosen);
        }
        else
            visit(data);
        return vector(name, features);
    }
    function shp(name, buf) {
        const v = new DataView(buf), int = (at) => v.getInt32(at, true);
        if (buf.byteLength < 100 || v.getInt32(0) !== 9994 || v.getInt32(24) * 2 !== buf.byteLength ||
            int(28) !== 1000 || ![5, 15, 25].includes(int(32)))
            fail('badShp');
        const features = [];
        let total = 0;
        for (let offset = 100; offset < buf.byteLength;) {
            const start = offset + 8;
            if (start + 4 > buf.byteLength)
                fail();
            offset = start + v.getInt32(start - 4) * 2;
            if (offset < start + 4 || offset > buf.byteLength)
                fail();
            if (!int(start))
                continue;
            if (int(start) !== int(32) || start + 44 > offset)
                fail();
            const n = int(start + 36), size = int(start + 40), xy = start + 44 + 4 * n;
            if (n < 1 || size < n * 4 || xy + 16 * size > offset || int(start + 44) !== 0)
                fail();
            if ((total += size) > 500000)
                fail(true);
            const rings = [];
            let a = 0;
            for (let i = 0; i < n; i++) {
                const b = i === n - 1 ? size : int(start + 48 + 4 * i);
                if (b <= a || b > size)
                    fail();
                const ring = [];
                for (; a < b; a++)
                    ring.push(point([v.getFloat64(xy + a * 16, true), v.getFloat64(xy + a * 16 + 8, true)]));
                rings.push(ring);
            }
            features.push({ id: v.getInt32(start - 8), props: {}, rings });
        }
        return vector(name, features);
    }
    async function load(file) {
        if (file.size > 48 * 1024 * 1024)
            fail(true);
        const name = file.name.replace(/\.[^.]+$/, '');
        if (/\.shp$/i.test(file.name))
            return shp(name, await file.arrayBuffer());
        if (/\.(png|bmp)$/i.test(file.name)) {
            const header = new DataView(await file.slice(0, 32).arrayBuffer());
            if (header.byteLength < 24)
                fail('badImage');
            if (header.getUint32(0) === 0x89504e47 && header.getUint32(4) === 0x0d0a1a0a) {
                if (header.getUint32(16) * header.getUint32(20) > 16000000)
                    fail(true);
            }
            else if (header.getUint16(0) !== 0x424d)
                fail('badImage');
            const trace = root.MapTrace;
            const { width, height, regions } = await trace.traceImage(file, { pixel: true, strictRGB: true, joinSameColor: true });
            if (!regions.length)
                fail();
            const out = preset(name, width, height);
            for (const { color, d } of regions) {
                const key = 'rgb_' + color.slice(1);
                out.district.names.house[key] = color;
                out.district.svgMap.shapes.push({ key, tag: 'path', attrs: { d, 'fill-rule': 'evenodd' } });
                out.worldMap.provinceGeography[key] = { terrainColor: color };
            }
            return out;
        }
        return json(name, root.HemiFile.parseJson(await root.HemiFile.readText(file)));
    }
    const api = { json, shp, load };
    if (typeof module !== 'undefined' && module.exports)
        module.exports = api;
    else
        root.HemiMapImport = api;
})((typeof window === 'undefined' ? globalThis : window));
