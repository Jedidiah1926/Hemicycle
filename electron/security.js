// 앱 창이 할 수 있는 일을 게임에 필요한 것으로 줄인다: 앱 화면만 열고, 인터넷은 그림만 받고, 권한은 정한 것만 준다
const path = require('path');
const { fileURLToPath } = require('url');

const ROOT = path.join(__dirname, '..');
// 앱 폴더 바로 아래의 화면(.html)인지 — 앱 기능(window.hemicycleDesktop)을 쓸 수 있는 곳은 이 화면들뿐이다
function isAppPage(url, root = ROOT) {
    try {
        const u = new URL(String(url));
        if (u.protocol !== 'file:') return false;
        const rel = path.relative(root, fileURLToPath(u));
        return /^[^/\\]+\.html$/i.test(rel) && !rel.startsWith('..');
    } catch (e) { return false; }
}
// 바깥 링크는 기본 브라우저로 — http(s)만. 다른 프로그램을 부르는 주소(file: · ms-…: 등)는 열지 않는다
function isExternal(url) {
    try { return ['http:', 'https:'].includes(new URL(String(url)).protocol); } catch (e) { return false; }
}
// 게임이 쓰는 권한: 글자 복사 · 전체 화면 · 설정의 PC 폰트 목록
const PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen', 'local-fonts']);
const allowsPermission = (permission, url) => PERMISSIONS.has(permission) && isAppPage(url);
// 시나리오 이벤트 그림(image)에는 인터넷 주소를 적을 수 있다. 그 밖의 요청은 게임에 없다 (업데이트 확인은 메인 프로세스가 따로 한다)
const allowsRequest = type => type === 'image';

function harden(session) {
    session.webRequest.onBeforeRequest({ urls: ['http://*/*', 'https://*/*', 'ws://*/*', 'wss://*/*'] }, (d, done) => {
        const ok = allowsRequest(d.resourceType);
        if (!ok) console.warn('blocked request:', d.resourceType, d.url.slice(0, 200));
        done({ cancel: !ok });
    });
    session.setPermissionRequestHandler((wc, permission, done, details) => done(allowsPermission(permission, (details && details.requestingUrl) || (wc && wc.getURL()))));
    session.setPermissionCheckHandler((wc, permission, origin, details) => allowsPermission(permission, (details && details.requestingUrl) || (wc && wc.getURL())));
}
function guardContents(contents, openExternal) {
    contents.setWindowOpenHandler(({ url }) => { if (isExternal(url)) openExternal(url); return { action: 'deny' }; });
    contents.on('will-navigate', (e, url) => {
        if (isAppPage(url)) return;
        e.preventDefault(); // 창에 끌어다 놓은 파일도 여기로 온다
        if (isExternal(url)) openExternal(url);
    });
    contents.on('will-attach-webview', e => e.preventDefault());
}
module.exports = { isAppPage, isExternal, allowsPermission, allowsRequest, harden, guardContents };
