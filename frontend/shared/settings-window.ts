// ===== 설정 창 · 로드맵 창 — 화면을 떠나지 않게 settings.html · roadmap.html을 창(iframe, ?embed=1)으로 띄운다 =====
// 설정: 메인 메뉴와 게임 화면이 함께 쓴다. 테마 · 테마 색은 js/thememode.js · js/theme.js가 storage 이벤트로 바로 따라온다. 나머지는 부르는 화면이 hooks로 받는다:
//   window.HemiSettingsHooks = { open(), close(), language(code) } — language: 고른 언어로 이 화면을 다시 여는 방법 (없으면 바꾸고 새로고침 — js/settings-page.js)
type FrameCloser = 'closeSettingsPanel' | 'closeRoadmap'
interface FrameWindowOptions { id: string; titleKey: string; closer: FrameCloser; wide?: boolean; warmUrl?: string; onOpen?(): void; onClose?(): void }

(function () {
    'use strict';
    const hooks = () => window.HemiSettingsHooks || {};
    // id: 층의 id, titleKey: 제목 키, closer: 닫을 때 부를 전역 함수 이름 (게임 화면이 감싸 쓸 수 있게 이름으로 부른다)
    function frameWindow({ id, titleKey, closer, wide, onOpen, onClose, warmUrl }: FrameWindowOptions) {
        let back: HTMLElement | null = null, warmTimer: ReturnType<typeof setTimeout> | undefined;
        const isOpen = () => { const ov = document.getElementById(id); return !!ov && ov.style.display !== 'none'; };
        function layer(title: string) {
            let ov = document.getElementById(id);
            if (!ov) {
                ov = document.createElement('div');
                ov.id = id;
                ov.className = 'settings-frame-overlay';
                // 창을 여닫는 것은 게임 상태를 바꾸지 않는다 — 실행 취소의 화면 변화 감시가 세이브 전체를 다시 글자로 만들지 않게 (js/game/undo.js)
                ov.setAttribute('data-undo-ignore', '');
                ov.style.display = 'none';
                ov.addEventListener('mousedown', e => { if (e.target === ov) window[closer](); });
                document.body.appendChild(ov);
            }
            HemiGameUI.dialogFrame(ov, { title, wide: !!wide, closeLabel: i18n('sim.main.2'), close: () => window[closer]() });
            return ov;
        }
        // 누른 순간에 문서와 스크립트를 처음부터 읽으면 멈칫한다 — 한가할 때 읽어만 두고, 값은 열 때 읽는다
        function warm(delay: number) {
            if (!warmUrl) return;
            clearTimeout(warmTimer);
            const load = () => { if (!isOpen()) layer(i18n(titleKey)).querySelector('iframe')!.src = warmUrl; };
            warmTimer = setTimeout(() => { if ('requestIdleCallback' in window) requestIdleCallback(load, { timeout: 4000 }); else load(); }, delay);
        }
        // 미리 읽어 둔 문서가 준비됐으면 그 주소만 바꿔 시작하고, 아니면 평소처럼 읽는다
        function show(frame: HTMLIFrameElement, src: string) {
            const page = frame.contentWindow;
            try { if (page && page.startSettings) { page.startSettings(src); return; } } catch (e) { /* 주소를 바꿀 수 없는 환경 — 새로 읽는다 */ }
            frame.src = src;
        }
        function open(src: string, title = i18n(titleKey)) {
            clearTimeout(warmTimer);
            const ov = layer(title);
            if (!isOpen()) back = document.activeElement as HTMLElement | null;
            if (onOpen) onOpen();
            window.HemiBackground?.stop();
            ov.style.display = '';
            show(ov.querySelector('iframe')!, src);
            ov.dataset.open = 'true';
            ov.querySelector<HTMLElement>('.settings-frame-close')!.focus({ preventScroll: true });
        }
        function close() {
            if (!isOpen()) return;
            const ov = document.getElementById(id)!;
            ov.style.display = 'none';
            delete ov.dataset.open;
            ov.querySelector('iframe')!.src = 'about:blank';
            if (back && back.isConnected && back.focus) back.focus({ preventScroll: true });
            back = null;
            if (onClose) onClose();
            if (!document.hidden) window.HemiBackground?.start();
            warm(2000);
        }
        document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen() && !HemiLayers.covered(document.getElementById(id), e)) { e.stopImmediatePropagation(); window[closer](); } }, true);
        if (document.readyState === 'complete') warm(1200); else window.addEventListener('load', () => warm(1200), { once: true });
        return { open, close };
    }

    const settings = frameWindow({ id: 'settingsPanelLayer', titleKey: 'sim.tabBar.10', closer: 'closeSettingsPanel', warmUrl: 'settings.html?embed=1&warm=1', onOpen() { hooks().open?.(); }, onClose() { hooks().close?.(); } });
    // scope: 'game' 이 게임의 진행 · 연출도 정할 수 있게 (게임 화면이면 저절로) · 'new' 새 게임의 진행 · 연출만 (시작하기 창)
    window.openSettingsPanel = (section, scope) => {
        const inGame = typeof window.getAppState === 'function' && !document.body.classList.contains('no-open-tab');
        const sc = scope === 'new' || inGame ? '&for=' + (scope === 'new' ? 'new' : 'game') : '';
        const tab = typeof section === 'string' ? section : 'theme';
        settings.open('settings.html?embed=1' + sc + '#' + tab, i18n(scope === 'new' ? 'saveSelect.play' : 'sim.tabBar.10'));
    };
    window.closeSettingsPanel = settings.close;

    const roadmap = frameWindow({ id: 'roadmapLayer', titleKey: 'home.menu.roadmap', closer: 'closeRoadmap', wide: true });
    window.openRoadmap = page => roadmap.open('roadmap.html?embed=1' + (page === 'updates' ? '#updates' : ''));
    window.closeRoadmap = roadmap.close;
})();
