// 창 상태(크기 · 위치 · 표시 방식 · 세이브 폴더 위치)를 파일로 두는 일과, 창을 모니터에 맞추는 계산. Electron 없이도 시험할 수 있다 (tests/electron-shell.test.cjs)
const fs = require('fs');

// 저장 폴더 위치도 이 파일에 있어서 깨지면 세이브가 사라진 것처럼 보인다 — 다른 이름으로 다 쓴 뒤 바꿔 끼우고, 직전 것을 .bak으로 남긴다
const isState = v => !!v && typeof v === 'object' && !Array.isArray(v);
function readState(file) {
    for (const f of [file, file + '.bak']) {
        try { const v = JSON.parse(fs.readFileSync(f, 'utf8')); if (isState(v)) return v; } catch (e) { /* 다음 것 */ }
    }
    return {};
}
function writeState(file, state) {
    const tmp = file + '.tmp';
    try {
        fs.writeFileSync(tmp, JSON.stringify(state));
        try { if (isState(JSON.parse(fs.readFileSync(file, 'utf8')))) fs.copyFileSync(file, file + '.bak'); } catch (e) { /* 처음이거나 깨진 파일 — 예전 .bak을 그대로 둔다 */ }
        fs.renameSync(tmp, file);
        return true;
    } catch (e) {
        try { fs.unlinkSync(tmp); } catch (x) { /* 없음 */ }
        return false;
    }
}

// 창을 작업 영역(작업 표시줄을 뺀 화면)보다 크지 않게. area가 최소 크기보다 작으면(DPI 200% 등) 최소 크기도 함께 줄인다
function fitWindow(want, area, min) {
    const minWidth = Math.min(min.width, area.width), minHeight = Math.min(min.height, area.height);
    const width = Math.min(area.width, Math.max(minWidth, want.width)), height = Math.min(area.height, Math.max(minHeight, want.height));
    const out = { width, height, minWidth, minHeight };
    if (Number.isFinite(want.x) && Number.isFinite(want.y)) {
        // 줄어든 창만 화면 안으로 당긴다 — 일부러 화면 끝에 걸쳐 둔 창은 그대로
        out.x = width < want.width ? Math.min(Math.max(want.x, area.x), area.x + area.width - width) : want.x;
        out.y = height < want.height ? Math.min(Math.max(want.y, area.y), area.y + area.height - height) : want.y;
    }
    return out;
}
module.exports = { readState, writeState, fitWindow };
