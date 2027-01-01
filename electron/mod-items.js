// ===== 언어 팩 · 테마 · 폰트 · 프리셋 모드의 켜고 끄기와 의존성 =====
// 화면이 뜨기 전에 정해야 하므로 앱이 고른다. 규칙은 스크립트 모드와 같다 (frontend/src/content/mods).
// 모드 하나 = 폴더 하나. id를 적지 않은 모드는 폴더나 창작마당 번호로 만든 id를 쓰므로 예전 모드도 그대로 켜진다.
const fs = require('fs');
const { createHash } = require('crypto');
const { mods: rules } = require('../js/content-core.js');

const KINDS = { languages: 'language', themes: 'theme', fonts: 'font', presets: 'preset', presetLangs: 'preset-language' };

function readOff(file) {
    try {
        const list = JSON.parse(fs.readFileSync(file, 'utf8'));
        return new Set(Array.isArray(list) ? list.filter(id => typeof id === 'string') : []);
    } catch (e) { // 없거나 깨졌으면 모두 켠다. 깨진 기록은 다음에 덮어쓰기 전에 옆에 남겨 둔다
        if (e instanceof SyntaxError) { try { fs.copyFileSync(file, file + '.broken'); } catch (x) { /* 남기지 못해도 계속 */ } }
        return new Set();
    }
}
function writeOff(file, off) {
    fs.writeFileSync(file + '.tmp', JSON.stringify([...off]));
    fs.renameSync(file + '.tmp', file);
}

function describe(pack) {
    const kinds = Object.keys(KINDS).filter(k => pack[k].length);
    if (!kinds.length) return null;
    const { item, source, itemId, folder } = pack;
    const title = item.title || pack.languages[0]?.pack.name || pack.themes[0]?.theme.name || pack.fonts[0]?.title || folder;
    const own = String(item.id ?? '').trim();
    const id = rules.validModId(own) && !rules.reservedModId(own) ? own
        : itemId ? 'workshop.' + itemId : 'local.' + createHash('sha1').update(folder).digest('hex').slice(0, 12);
    const { meta, issues } = rules.readModMeta({ ...item, id, name: item.name || title });
    return { pack, meta, issues, kinds: kinds.map(k => KINDS[k]), source, folder };
}

/** 폴더에서 읽은 것들 → 켜진 모드의 내용만 모은 목록 + items(모드별 상태). 스크립트 모드는 모두 그대로 넘긴다 */
function pick(packs, { off, gameVersion, hasContent }) {
    const found = packs.map(describe).filter(Boolean), seen = new Set();
    found.forEach(m => { m.duplicate = seen.has(m.meta.id); seen.add(m.meta.id); });
    const own = found.filter(m => !m.duplicate);
    // 스크립트 모드는 있는지와 버전만 본다. 켜고 끈 상태는 게임 화면의 설정이라 여기서 알 수 없다
    const scripts = packs.flatMap(p => p.scripts).map(s => rules.readModMeta(s.data, s.item).meta)
        .filter(meta => meta && !seen.has(meta.id))
        .map(meta => ({ meta: { ...meta, dependencies: [], conflicts: [], loadAfter: [], requiresContent: [], gameVersion: '' } }));
    const plan = new Map(rules.resolveMods([...own, ...scripts], { off, gameVersion, hasContent }).mods.map(r => [r.id, r]));
    const state = m => m.duplicate ? { status: 'blocked', issues: [{ code: 'duplicate-id', id: m.meta.id }] } : plan.get(m.meta.id);
    const on = new Set(found.filter(m => state(m).status === 'active').map(m => m.pack));
    const out = Object.fromEntries(Object.keys(KINDS).map(k => [k, packs.filter(p => on.has(p)).flatMap(p => p[k])]));
    out.scripts = packs.flatMap(p => p.scripts);
    out.items = found.map(m => {
        const { status, issues } = state(m);
        return { meta: m.meta, kinds: m.kinds, source: m.source, folder: m.folder, status, duplicate: m.duplicate,
            issues: issues.map(i => ({ code: i.code, vars: rules.issueVars(i) })) };
    });
    return out;
}

module.exports = { pick, readOff, writeOff };
