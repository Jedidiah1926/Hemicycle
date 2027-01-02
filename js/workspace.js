// The game owns the active screen. Browsing a folder must not run a game action.
document.addEventListener('DOMContentLoaded', () => {
    const $ = s => document.querySelector(s);
    const body = document.body, nav = $('#sideNav'), groups = $('#mnGroups');
    if (!nav || !groups) return;
    const panel = $('.controls'), content = $('.controls-content'), menu = $('#saveTabBar');
    const bar = document.createElement('header'), tabs = document.createElement('nav');
    bar.id = 'workspaceBar';
    bar.dataset.undoIgnore = '';
    menu.dataset.undoIgnore = '';
    tabs.id = 'workspaceTabs';
    bar.append(tabs);
    body.prepend(bar);
    body.classList.add('workspace');
    if (body.classList.contains('side-nav-collapsed')) $('#mnCollapseBtn').click();

    function button(parent, id, controls) {
        const b = document.createElement('button');
        b.type = 'button';
        if (id) b.id = id;
        b.setAttribute('aria-controls', controls);
        parent.append(b);
        return b;
    }
    panel.id ||= 'gameControls';
    const grip = button($('#panelResizer'), 'controlsGrip', panel.id);
    const menuButton = button(bar, 'workspaceMenu', menu.id);
    menuButton.textContent = '☰ ' + i18n('sim.workspace.menu');
    const tones = {setup:180, law:270, election:39, vote:350, cabinet:151, court:218, nation:30, economy:166, world:247};
    const info = $('#dispInfoBar');
    const clock = document.createElement('div');
    clock.id = 'workspaceClock';
    bar.insertBefore(clock, menuButton);
    const clockNodes = [...info.querySelectorAll('#dispInfoDate,#dispDateControls,#dispDateSettingsBtn,#worldTimeBar,#campaignTimeBar')];
    clock.append(...clockNodes);
    const tools = $('#panelTools'), jump = $('#partyJump');
    tools.dataset.undoIgnore = '';
    // Follow time-control wrapping, including campaign speed and long session names.
    new ResizeObserver(() => body.style.setProperty('--status-height', info.offsetHeight + 'px')).observe(info);
    const scrollTo = top => content.scrollTo({top, behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    $('#panelTop').onclick = () => scrollTo(0);
    $('#panelBottom').onclick = () => scrollTo(content.scrollHeight);
    const partyNames = () => [...content.querySelectorAll('#partyInfoList [data-party-field="name"]')].filter(e => e.offsetWidth);
    function updateTools() {
        if (!panel.offsetWidth) return;
        const long = content.scrollHeight - content.clientHeight > (tools.hidden ? 130 : 100);
        tools.hidden = !long;
        jump.hidden = !long || !$('#contentParty.active') || !partyNames().length;
        if (long) updatePosition();
        if (!jump.hidden && !jump.options.length) jump.add(new Option(i18n('sim.workspace.party'), ''));
    }
    function fillParties() {
        jump.replaceChildren(new Option(i18n('sim.workspace.party'), ''));
        for (const input of partyNames()) jump.add(new Option(input.value || '—', input.dataset.partyIndex));
    }
    jump.onfocus = fillParties;
    jump.onpointerdown = fillParties;
    jump.onchange = () => {
        const input = partyNames().find(e => e.dataset.partyIndex === jump.value);
        if (input) {
            input.scrollIntoView({block:'center'});
            input.focus({preventScroll:true});
        }
        jump.selectedIndex = 0;
    };
    function updatePosition() {
        if (!content.clientHeight) return;
        if (isOpen() && screen) positions.set(screen, content.scrollTop);
        if (tools.hidden || !jump.hidden) return;
        const total = content.scrollHeight - content.clientHeight;
        const position = Math.round(100 * content.scrollTop / Math.max(1, total)) + "%";
        if (tools.dataset.position !== position) tools.dataset.position = position;
    }
    content.addEventListener('scroll', updatePosition, {passive:true});
    const sizes = new ResizeObserver(updateTools);
    sizes.observe(content);
    for (const child of content.children) sizes.observe(child);
    const items = new Map(), positions = new Map();
    let browsing, last = 'controls', previous, active, screen;
    const sideOpen = () => !body.classList.contains('navHidden');
    const isOpen = () => !body.classList.contains('controlsHidden');
    const widthKey = () => {
        const mode = screen?.split(':')[1];
        return PANEL_RESIZER_WIDTH_KEY + (mode === 'war' ? '.war' : /^(worldmap|regions|district)$/i.test(mode) ? '.map' : '');
    };
    // Tutorials point at the original save bar and several groups at once.
    document.addEventListener('hemi-tutorial', () => {
        const tour = $('.tut-layer');
        const running = tour && !tour.hidden && tour.style.display !== 'none';
        body.classList.toggle('workspace', !running);
        bar.hidden = !!running;
        if (running) $('#dispInfoSession').before(...clockNodes);
        else clock.append(...clockNodes);
        if (!running && body.classList.contains('side-nav-collapsed')) $('#mnCollapseBtn').click();
        setMenu(false);
    });
    function setMenu(open) {
        menu.classList.toggle('menuOpen', open);
        menuButton.setAttribute('aria-expanded', String(open));
    }
    setMenu(false);
    menuButton.onclick = () => setMenu(!menu.classList.contains('menuOpen'));
    document.addEventListener('pointerdown', e => {
        if (!menu.contains(e.target) && !menuButton.contains(e.target)) setMenu(false);
    });
    menu.addEventListener('click', e => {
        if (e.target.closest('.save-tab-save,.save-tab')) {
            menuButton.focus();
            setMenu(false);
        }
    }, true);
    // Keep the contents at their natural width while the adjacent view gains space.
    const slides = new Map();
    function slide(el, hiddenClass, on) {
        if (body.classList.contains(hiddenClass) === !on) return;
        const previous = slides.get(el);
        const current = previous && parseFloat(getComputedStyle(el).marginRight);
        previous?.cancel();
        body.classList.toggle(hiddenClass, !on);
        el.classList.add('sliding');
        const width = el.offsetWidth;
        const margin = parseFloat(getComputedStyle(el).marginRight);
        const start = previous ? current : on ? -width : margin;
        const end = on ? margin : -width;
        const frame = value => {
            const offset = (margin - value) * width / (width + margin);
            return {marginRight:value+'px', transform:'translateX(-'+offset+'px)', clipPath:'inset(0 0 0 '+offset+'px)'};
        };
        function finish() {
            slides.delete(el);
            el.classList.remove('sliding');
            if (!slides.size) {
                body.classList.remove('side-nav-moving');
                window.dispatchEvent(new Event('hemi-side-nav-settled'));
            }
        }
        if (!width || matchMedia('(prefers-reduced-motion: reduce)').matches) return finish();
        body.classList.add('side-nav-moving');
        const animation = el.animate([frame(start), frame(end)], {
            duration: Math.max(90, 215 * Math.abs(end-start)/(width+margin)),
            easing:'cubic-bezier(.22,.7,.2,1)', fill:'both'
        });
        slides.set(el, animation);
        animation.onfinish = () => {
            if (slides.get(el) !== animation) return;
            animation.cancel();
            finish();
        };
    }
    // Group only the navigation. Keep the individual screen IDs for search and saves.
    const compactTabs = {setup:'setup', law:'setup', election:'election', vote:'election', cabinet:'cabinet', nation:'nation'};
    let compact = false;
    function category(g) {
        if (!compact || !g || g.dataset.main === 'help') return g;
        const key = compactTabs[g.dataset.main] || 'nation';
        return groups.querySelector('.mn-group[data-main="' + key + '"]') || g;
    }
    function side(on) {
        slide(nav, 'navHidden', on);
        if (on) last = 'nav';
        for (const [group, tab] of items) {
            group.classList.toggle('browsing', category(group) === browsing);
            tab.setAttribute('aria-expanded', String(on && group === browsing));
        }
    }
    function controls(on) {
        if (isOpen()) positions.set(screen, content.scrollTop);
        slide(panel, 'controlsHidden', on);
        grip.dataset.arrow = on ? '‹' : '›';
        grip.setAttribute('aria-label', i18n('sim.workspace.toggle'));
        grip.setAttribute('aria-expanded', String(on));
        if (on) {
            last = 'controls';
            content.scrollTop = positions.get(screen) || 0;
        }
    }
    function toggle() { controls(!isOpen()); }
    grip.onclick = e => { if (e.detail < 2) toggle(); };
    $('#closeControls').onclick = () => { controls(false); grip.focus(); };

    function refresh() {
        const next = groups.querySelector('.mn-group.active');
        const changed = compact !== nav.classList.contains('mn-simple');
        compact = nav.classList.contains('mn-simple');
        for (const g of groups.querySelectorAll('.mn-group')) {
            const head = g.querySelector('.mn-group-head');
            if (!head) continue;
            if (!items.has(g)) {
                const tab = button(tabs, '', nav.id);
                items.set(g, tab);
                const hue = tones[g.dataset.main];
                if (hue != null) tab.style.setProperty('--category', 'hsl(' + hue + ' 78% var(--tab-lightness,72%))');
                tab.onclick = () => {
                    if (g === browsing && sideOpen()) return side(false);
                    browsing = g;
                    side(true);
                    if (g.classList.contains('closed') || !g.querySelector('.mn-item')) head.click();
                    groups.scrollTop = 0;
                };
            }
            const tab = items.get(g);
            tab.hidden = g.dataset.main === 'help' || (compact ? category(g) !== g : g.style.display === 'none');
            const label = compact && g.dataset.main === 'election'
                ? i18n('sim.workspace.politics')
                : head.querySelector('.mn-label')?.textContent || head.title;
            const icon = head.querySelector('.mn-icon');
            if (tab.getAttribute('aria-label') !== label) {
                tab.setAttribute('aria-label', label);
                tab.replaceChildren(...(icon ? [icon.cloneNode(true)] : []), label);
            }
        }
        if (compact) {
            for (const [g, tab] of items) {
                if (g.dataset.main === 'help' || category(g) !== g) continue;
                tab.hidden = ![...items.keys()].some(member => category(member) === g &&
                    member.style.display !== 'none' && !member.classList.contains('mn-group-locked'));
            }
        }
        if (changed || next !== active || !browsing || (browsing.dataset.main !== 'help' && items.get(browsing)?.hidden)) {
            active = next;
            browsing = category(next) || [...items].find(([, t]) => !t.hidden)?.[0];
        }
        const before = last;
        side(sideOpen());
        last = before;
        const main = viewState.currentMainTab;
        const key = main + ':' + viewState.currentSubTab[main];
        if (key !== screen) {
            const old = widthKey();
            // The previous screen may already be hidden and have lost its scroll range.
            screen = key;
            if (old !== widthKey()) applyControlsPanelWidth(Number(safeGetLocal(widthKey())) || PANEL_RESIZER_DEFAULT_WIDTH);
            content.scrollTop = positions.get(key) || 0;
            requestAnimationFrame(updateTools);
        }
    }
    refresh();
    controls(true);
    new MutationObserver(refresh).observe(nav, {attributes:true, attributeFilter:['class']});
    new MutationObserver(refresh).observe(groups, {subtree:true, childList:true, attributes:true, attributeFilter:['class','style']});
    nav.addEventListener('click', e => {
        const item = e.target.closest('.mn-item:not(.mn-locked):not(:disabled)');
        if (bar.hidden || !item || e.target.closest('.mn-fold')) return;
        if (item.matches('.mn-sub-head') && !item.parentElement.classList.contains('single')) {
            if (!isOpen()) controls(true);
            return;
        }
        if (item.classList.contains('active')) {
            e.stopPropagation();
            toggle();
        } else controls(true);
    }, true);
    document.addEventListener('keydown', e => {
        if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'k') side(true);
    }, true);
    $('#mnSearchInput').addEventListener('focus', () => side(true));
    $('#mnSearchResults').addEventListener('click', () => controls(true), true);
    $('#mnSearchInput').addEventListener('keydown', e => {
        if (e.key === 'Enter' && !$('#mnSearchResults').hidden) controls(true);
    }, true);
    window.hemiWorkspace = {
        openHelp() {
            const help = groups.querySelector('[data-main="help"]');
            setMenu(false);
            switchMainTab('help');
            browsing = help;
            side(true);
            if (help.classList.contains('closed')) help.querySelector('.mn-group-head').click();
            groups.scrollTop = 0;
            controls(true);
            content.tabIndex = -1;
            content.focus({preventScroll:true});
        },
        widthKey, toggle, openControls: () => controls(true),
        escape() {
            if (bar.hidden) return;
            if (menu.classList.contains('menuOpen')) { setMenu(false); menuButton.focus(); return; }
            if (isOpen() && (!sideOpen() || last === 'controls')) controls(false);
            else if (sideOpen()) side(false);
        }
    };
    let keyboardFocus = false;
    document.addEventListener('pointerdown', () => { keyboardFocus = false; }, true);
    document.addEventListener('focusin', e => { if (e.target.matches(':focus-visible')) keyboardFocus = true; });
    document.addEventListener('keydown', e => {
        if (bar.hidden || e.defaultPrevented || e.repeat || e.key !== 'Tab' || e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) return;
        if (HemiLayers.top(e) || menu.classList.contains('menuOpen') || isDatePanelOpen() || isSavePanelOpen()) return;
        if (e.target.closest('input,select,textarea,[contenteditable=true],a,summary') ||
            (e.target !== body && keyboardFocus)) return;
        e.preventDefault();
        if (sideOpen() || isOpen()) {
            previous = [sideOpen(), isOpen(), last];
            controls(false);
            side(false);
        } else {
            const [s, p, order] = previous || [true,true,'controls'];
            side(s);
            controls(p);
            last = order;
            previous = null;
        }
    });
});
