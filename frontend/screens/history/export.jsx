// ===== 세력 변화 도표 · 위키 틀 · 국가 순위를 그림 파일로 (js/history.js가 부른다) =====
// ctx.S(세이브에 담는 상태) · ctx.ui(고른 보기)는 불러올 때 통째로 바뀌므로 늘 ctx로 읽는다.
(function () {
    'use strict';
    (window.HemiHistoryParts ||= {}).exports = (ctx) => {
        const {
            el,
            fgFor,
            wikiNotes,
            serializeSvg,
            emblemSvg,
            splitRows,
            chName,
            inkFor,
            outParties,
            nationName,
            ranked,
            blocOf,
            ideoOf,
            flagSrc,
            rowName,
            wikiData,
        } = ctx;
        // ================= 우클릭 내보내기 (세력 변화 도표 · 위키 틀 · 국가 순위) =================
        // 본 화면의 우클릭 "내보내기..." 메뉴 · 옵션 창(PNG · JPG · SVG, 해상도)을 그대로 쓰고, 그림은 여기서 그린다.
        // 위키 틀 · 국가 순위는 HTML이라 <foreignObject>로 담으면 Chromium이 캔버스를 오염시켜 PNG로 못 뽑으므로,
        // 같은 모양을 SVG 도형으로 다시 그린다 (국기 · 로고는 data: 그림이라 SVG 안에서도 그려짐)
        const X = (s) =>
            String(s == null ? '' : s).replace(
                /[&<>"']/g,
                (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
            );
        // 화면과 같은 글꼴 — 모던 테마는 Pretendard Variable(css/modern.css의 이름), 네온 테마는 둥근모
        const FONT_MODERN =
            "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif";
        const FONT_NEON = "NeoDunggeunmo, 'Noto Sans KR', 'Malgun Gothic', monospace";
        let FONT = FONT_MODERN;
        // PNG · JPG도 화면 글꼴로 — SVG를 그림으로 구우면 웹 글꼴을 못 쓰므로, 글자만 빼고 구운 뒤 캔버스에 글자를 따로 쓴다 (rasterize 아래)
        const pickFont = () => {
            FONT = typeof isModernTheme === 'function' && !isModernTheme() ? FONT_NEON : FONT_MODERN;
        };
        // 글자 폭을 재기 전에 글꼴을 받아 둔다 (안 받아진 채로 재면 기본 글꼴 폭이 됨)
        async function loadExportFont() {
            try {
                await Promise.race([
                    Promise.all(
                        ['400', '700', '800'].map((w) => document.fonts.load(`${w} 16px ${FONT}`, '가나다ABC123'))
                    ),
                    new Promise((ok) => setTimeout(ok, 3000)),
                ]);
            } catch (e) {
                /* 못 받으면 기본 글꼴로 */
            }
        }
        const measureCtx = document.createElement('canvas').getContext('2d');
        const textW = (t, size, weight = 400) => {
            measureCtx.font = `${weight} ${size}px ${FONT}`;
            return measureCtx.measureText(String(t)).width;
        };
        // 글자를 폭에 맞춰 여러 줄로 (한글은 글자 단위로 끊어도 자연스러움)
        function wrapText(t, size, maxW, weight = 400) {
            const out = [];
            let line = '';
            for (const ch of String(t)) {
                if (textW(line + ch, size, weight) > maxW && line) {
                    out.push(line);
                    line = ch.trim() ? ch : '';
                } else line += ch;
            }
            if (line) out.push(line);
            return out;
        }
        const clip = (t, size, maxW, weight = 400) => {
            let s = String(t);
            if (textW(s, size, weight) <= maxW) return s;
            while (s && textW(s + '…', size, weight) > maxW) s = s.slice(0, -1);
            return s + '…';
        };
        const cssVar = (el, name, fb) => {
            try {
                return (getComputedStyle(el).getPropertyValue(name) || '').trim() || fb;
            } catch (e) {
                return fb;
            }
        };

        // ---- 위키 틀 ----
        function wikiSvg(d) {
            const W = 640,
                frame = ctx.S.wiki.frame || '#2b3a67',
                ffg = fgFor(frame);
            const { notes, mark, smallMark } = wikiNotes(d);
            let y = 0;
            const parts = [];
            // 머리: 엠블럼 | 제목 · 원내 구성
            const headH = 92;
            parts.push(`<rect x="0" y="0" width="${W}" height="${headH}" fill="${X(frame)}"/>`);
            const tw = Math.max(textW(d.title, 16, 700), textW(i18n('sim.history.80'), 24, 800));
            const emW = 90,
                gap = 16,
                total = emW + gap * 2 + 1 + tw,
                x0 = (W - total) / 2;
            parts.push(
                d.emblem
                    ? `<image href="${X(d.emblem)}" x="${x0}" y="16" width="${emW}" height="60" preserveAspectRatio="xMidYMid meet"/>`
                    : ['<g transform="translate(', x0 + 13, ',26)">', serializeSvg(emblemSvg(ffg)), '</g>'].join('')
            );
            parts.push(`<rect x="${x0 + emW + gap}" y="14" width="1" height="64" fill="${ffg}" opacity=".35"/>`);
            parts.push(
                `<text x="${x0 + emW + gap * 2 + 1}" y="40" font-size="16" font-weight="700" fill="${ffg}">${X(d.title)}</text>`
            );
            parts.push(
                `<text x="${x0 + emW + gap * 2 + 1}" y="70" font-size="24" font-weight="800" fill="${ffg}">${X(i18n('sim.history.80'))}</text>`
            );
            y = headH;
            const band = (h, fill, inner) => {
                parts.push(`<rect x="0" y="${y}" width="${W}" height="${h}" fill="${fill}"/>` + inner(y));
                y += h;
            };
            const ctext = (cy, t, size, weight, fill) =>
                `<text x="${W / 2}" y="${cy}" font-size="${size}" font-weight="${weight}" fill="${fill}" text-anchor="middle">${X(t)}</text>`;
            if (d.govName || d.period) {
                const h = d.govName && d.period ? 58 : 38;
                band(
                    h,
                    '#dedede',
                    (yy) =>
                        (d.govName ? ctext(yy + (d.period ? 24 : 25), d.govName, 16, 800, '#222') : '') +
                        (d.period ? ctext(yy + (d.govName ? 46 : 25), d.period, 13, 700, '#222') : '')
                );
            }
            // 의석 표시 (한 원 · 양원)
            const badge = (cx, cy, arr, color, size = 15) => {
                const c = color || '#5c5c5c',
                    light = fgFor(c) !== '#fff',
                    ink = light ? '#3d3d3d' : c;
                if (arr.length < 2) {
                    const t = i18n('sim.history.77', { arr: arr[0] }),
                        w = textW(t, size, 800) + 14,
                        h = size + 8;
                    return `<rect x="${cx - w / 2}" y="${cy - h / 2}" width="${w}" height="${h}" rx="5" fill="#fff"/><text x="${cx}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="${ink}" text-anchor="middle">${t}</text>`;
                }
                const ta = i18n('sim.history.77', { arr: arr[0] }),
                    tb = i18n('sim.history.77', { arr: arr[1] }),
                    wa = textW(ta, size, 800) + 16,
                    wb = textW(tb, size, 800) + 12,
                    h = size + 8,
                    x = cx - (wa + wb) / 2;
                return (
                    `<rect x="${x - 1.5}" y="${cy - h / 2 - 1.5}" width="${wa + wb + 3}" height="${h + 3}" rx="6" fill="#fff"/>` +
                    `<path d="M${x} ${cy - h / 2} h${wa} l-5 ${h} h-${wa - 5} z" fill="${light ? '#5c5c5c' : X(c)}"/>` +
                    `<text x="${x + (wa - 3) / 2}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="#fff" text-anchor="middle">${ta}</text>` +
                    `<text x="${x + wa + wb / 2 - 2}" y="${cy + size * 0.36}" font-size="${size}" font-weight="800" fill="${ink}" text-anchor="middle">${tb}</text>`
                );
            };
            const badgeW = (arr, size = 15) =>
                arr.length < 2
                    ? textW(i18n('sim.history.77', { arr: arr[0] }), size, 800) + 14
                    : textW(i18n('sim.history.77', { arr: arr[0] }), size, 800) +
                      16 +
                      textW(i18n('sim.history.77', { arr: arr[1] }), size, 800) +
                      12 +
                      3;
            // 글자 + 의석 표시를 한 덩어리로 가운데 정렬 (재적 · 비교섭단체 띠)
            const labelBadge = (cy, label, fill, arr, color) => {
                const lw = textW(label, 17, 800),
                    bw = badgeW(arr),
                    x0 = (W - (lw + 10 + bw)) / 2;
                return (
                    `<text x="${x0}" y="${cy + 6}" font-size="17" font-weight="800" fill="${fill}">${X(label)}</text>` +
                    badge(x0 + lw + 10 + bw / 2, cy, arr, color)
                );
            };
            const sec = (label) => band(40, '#dee5e5', (yy) => ctext(yy + 26, label, 17, 800, '#222'));
            const rowsOf = (arr) =>
                splitRows(arr).forEach((row) => {
                    const k = row.length,
                        cw = W / k,
                        big = k <= 2;
                    const anyLogo = row.some((p) => p.logoPhoto);
                    const h = (big ? 132 : 108) + (anyLogo ? 8 : 0);
                    row.forEach((p, i) => {
                        const c = p.color || '#888',
                            fg = fgFor(c),
                            x = i * cw;
                        const nameSize = big ? 20 : 17;
                        const logoH = p.logoPhoto ? (big ? 54 : 44) : 0;
                        const sup = mark.get(p.id) ? String(mark.get(p.id)) : '';
                        const contentH = logoH + (logoH ? 8 : 0) + nameSize + 8 + 23;
                        let cy = y + (h - contentH) / 2;
                        let g = `<rect x="${x}" y="${y}" width="${cw - (i < k - 1 ? 1 : 0)}" height="${h}" fill="${X(c)}"/>`;
                        if (logoH) {
                            if (p.logoBg === 'white')
                                g += `<rect x="${x + cw * 0.18}" y="${cy - 5}" width="${cw * 0.64}" height="${logoH + 10}" rx="6" fill="#fff"/><image href="${X(p.logoPhoto)}" x="${x + cw * 0.22}" y="${cy}" width="${cw * 0.56}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                            else
                                g += `<image href="${X(p.logoPhoto)}" x="${x + cw * 0.1}" y="${cy}" width="${cw * 0.8}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                            cy += logoH + 8;
                        }
                        const nm = clip(p.name, nameSize, cw - 24, 800);
                        const nw = textW(nm, nameSize, 800);
                        g += `<text x="${x + cw / 2 - (sup ? 4 : 0)}" y="${cy + nameSize * 0.85}" font-size="${nameSize}" font-weight="800" fill="${fg}" text-anchor="middle">${X(nm)}</text>`;
                        if (sup)
                            g += [
                                '<text x="',
                                x + cw / 2 + nw / 2 - 2,
                                '" y="',
                                cy + nameSize * 0.35,
                                '" font-size="',
                                Math.round(nameSize * 0.6),
                                '" font-weight="800" fill="',
                                fg,
                                '">',
                                sup,
                                '</text>',
                            ].join('');
                        cy += nameSize + 8;
                        g += badge(x + cw / 2, cy + 11, d.seats(p), c);
                        parts.push(g);
                    });
                    parts.push(`<rect x="0" y="${y + h}" width="${W}" height="1" fill="#fff" opacity=".75"/>`);
                    y += h + 1;
                });
            if (d.gov.length) {
                sec(d.gov.length > 1 ? i18n('sim.history.82') : i18n('sim.district.163'));
                rowsOf(d.gov);
                if (d.opp.length) {
                    sec(i18n('sim.district.164'));
                    rowsOf(d.opp);
                }
            } else if (d.opp.length) {
                sec(i18n('sim.history.83'));
                rowsOf(d.opp);
            }
            const small = [...d.minor, ...d.ind];
            if (small.length) {
                const smallSeats = d.chs.map((ch, i) => small.reduce((a, p) => a + d.seats(p)[i], 0));
                const label =
                    (d.minor.length ? i18n('sim.history.79') : i18n('sim.core.4')) +
                    (smallMark ? ` ${smallMark})` : '');
                band(44, '#808080', (yy) => labelBadge(yy + 22, label, '#fff', smallSeats, '#7f7f7f'));
            }
            band(46, frame, (yy) => labelBadge(yy + 23, i18n('sim.history.84'), ffg, d.totals, frame));
            const custom = (ctx.S.wiki.note || '').trim();
            const noteLines = [];
            notes.forEach((t, i) => wrapText(`${i + 1}. ${t}`, 13, W - 40).forEach((l) => noteLines.push(l)));
            if (custom) wrapText(`※ ${custom}`, 13, W - 40).forEach((l) => noteLines.push(l));
            const legend = d.chs.length > 1;
            if (noteLines.length || legend) {
                const h = 14 + noteLines.length * 22 + (legend ? 32 : 0) + 6;
                band(
                    h,
                    '#f2f2f2',
                    (yy) =>
                        HemiGameUI.joinViews(
                            noteLines.map((l, i) => ctext(yy + 28 + i * 22, l, 13, 400, '#333')),
                            ''
                        ) +
                        (legend
                            ? badge(
                                  W / 2,
                                  yy + 18 + noteLines.length * 22 + 14,
                                  [
                                      i18n('sim.history.99', { chs: chName(d.chs[0]) }).replace(/석$/, ''),
                                      i18n('sim.history.99', { chs: chName(d.chs[1]) }).replace(/석$/, ''),
                                  ],
                                  '#6b6b6b',
                                  12
                              )
                            : '')
                );
            }
            if (ctx.S.wiki.footer !== false)
                band(
                    44,
                    '#ffffff',
                    (yy) =>
                        `<rect x="0" y="${yy}" width="${W}" height="1" fill="#ddd"/>` +
                        ctext(yy + 28, i18n('sim.history.203'), 15, 700, '#222')
                );
            const H = y;
            return (
                `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W + 6}" height="${H + 6}" viewBox="-3 -3 ${W + 6} ${H + 6}" font-family="${X(FONT)}">` +
                `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="${X(frame)}"/><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${HemiGameUI.joinViews(parts, '')}</svg>`
            );
        }

        // ---- 원외정당 틀 ----
        function wikiOutSvg(d) {
            const W = 640,
                frame = ctx.S.wiki.frame || '#2b3a67',
                ink = inkFor(frame);
            const outs = outParties(d);
            const parts = [];
            let y = 0;
            const ctext = (cy, t, size, weight, fill) =>
                `<text x="${W / 2}" y="${cy}" font-size="${size}" font-weight="${weight}" fill="${X(fill)}" text-anchor="middle">${X(t)}</text>`;
            const headH = d.emblem ? 136 : 64;
            if (d.emblem)
                parts.push(
                    `<image href="${X(d.emblem)}" x="${W / 2 - 55}" y="14" width="110" height="70" preserveAspectRatio="xMidYMid meet"/>`
                );
            parts.push(ctext(headH - 20, i18n('sim.history.204', { title: nationName() || d.title }), 24, 800, ink));
            parts.push(`<rect x="0" y="${headH}" width="${W}" height="1" fill="#e3e3e3"/>`);
            y = headH + 1;
            if (d.govName || d.period) {
                const h = d.govName && d.period ? 58 : 38;
                parts.push(
                    `<rect x="0" y="${y}" width="${W}" height="${h}" fill="#dedede"/>` +
                        (d.govName ? ctext(y + (d.period ? 24 : 25), d.govName, 16, 800, '#222') : '') +
                        (d.period ? ctext(y + (d.govName ? 46 : 25), d.period, 13, 700, '#222') : '')
                );
                y += h;
            }
            const cw = W / 3;
            if (!outs.length) {
                parts.push(ctext(y + 40, i18n('sim.history.205'), 14, 400, '#555'));
                y += 64;
            }
            for (let i = 0; i < outs.length; i += 3) {
                const chunk = outs.slice(i, i + 3);
                const h = chunk.some((p) => p.logoPhoto) ? 136 : 96;
                for (let k = 0; k < 3; k++) {
                    const p = chunk[k],
                        x = k * cw;
                    if (!p) {
                        parts.push(`<rect x="${x}" y="${y}" width="${cw}" height="${h}" fill="#f4f4f4"/>`);
                        continue;
                    }
                    const c = p.color || '#888',
                        col = inkFor(c);
                    const logoH = p.logoPhoto ? 46 : 0;
                    const contentH = logoH + (logoH ? 8 : 0) + 20 + (p.abbr ? 22 : 0);
                    let cy = y + (h - contentH) / 2;
                    let g = '';
                    if (logoH) {
                        if (p.logoBg === 'white' || p.logoBg === 'none')
                            g += `<image href="${X(p.logoPhoto)}" x="${x + cw * 0.08}" y="${cy}" width="${cw * 0.84}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                        else
                            g += `<rect x="${x + cw * 0.14}" y="${cy - 3}" width="${cw * 0.72}" height="${logoH + 6}" rx="6" fill="${X(c)}"/><image href="${X(p.logoPhoto)}" x="${x + cw * 0.18}" y="${cy}" width="${cw * 0.64}" height="${logoH}" preserveAspectRatio="xMidYMid meet"/>`;
                        cy += logoH + 8;
                    }
                    g += `<text x="${x + cw / 2}" y="${cy + 16}" font-size="17" font-weight="800" fill="${X(col)}" text-anchor="middle">${X(clip(p.name, 17, cw - 16, 800))}</text>`;
                    if (p.abbr)
                        g += `<text x="${x + cw / 2}" y="${cy + 38}" font-size="16" font-weight="800" fill="${X(col)}" text-anchor="middle">(${X(p.abbr)})</text>`;
                    parts.push(g);
                }
                parts.push(
                    `<rect x="0" y="${y}" width="${W}" height="1" fill="#e3e3e3"/><rect x="${cw}" y="${y}" width="1" height="${h}" fill="#e3e3e3"/><rect x="${cw * 2}" y="${y}" width="1" height="${h}" fill="#e3e3e3"/>`
                );
                y += h;
            }
            if (ctx.S.wiki.footer !== false) {
                parts.push(
                    `<rect x="0" y="${y}" width="${W}" height="1" fill="#ddd"/>` +
                        ctext(y + 28, i18n('sim.history.203'), 15, 700, '#222')
                );
                y += 44;
            }
            const H = y;
            return (
                `<svg xmlns="http://www.w3.org/2000/svg" width="${W + 6}" height="${H + 6}" viewBox="-3 -3 ${W + 6} ${H + 6}" font-family="${X(FONT)}">` +
                `<rect x="-3" y="-3" width="${W + 6}" height="${H + 6}" fill="${X(frame)}"/><rect x="0" y="0" width="${W}" height="${H}" fill="#fff"/>${HemiGameUI.joinViews(parts, '')}</svg>`
            );
        }

        // ---- 국가 순위 ----
        function rankSvg() {
            const panel = document.getElementById('dispPanelRanking') || document.body;
            const bg = cssVar(panel, '--m-surface', '') || (isModernTheme() ? '#fff' : '#0a0c10');
            const text = cssVar(panel, '--hist-text', '#ddd'),
                dim = cssVar(panel, '--hist-dim', '#888'),
                line = cssVar(panel, '--hist-line', '#333'),
                acc = cssVar(panel, '--hist-acc', '#00ffff');
            const list = ranked();
            const W = 720,
                padX = 24,
                rowH = 46;
            const counts = ctx.S.blocs
                .map((b) => [b, ctx.S.ranking.rows.filter((r) => r.bloc === b.id).length])
                .filter(([, n]) => n);
            const parts = [];
            parts.push(
                `<text x="${W / 2}" y="44" font-size="26" font-weight="800" fill="${X(text)}" text-anchor="middle" letter-spacing="2">${X(ctx.S.ranking.title || i18n('sim.history.172'))}</text>`
            );
            // 진영 범례 (가운데 정렬)
            const items = counts.map(([b, n]) => ({
                b,
                t: `${b.name} ${n}`,
                w: 14 + textW(`${b.name} ${n}`, 13) + 16,
            }));
            let lx = (W - items.reduce((a, it) => a + it.w, 0)) / 2;
            items.forEach((it) => {
                parts.push(
                    `<rect x="${lx}" y="62" width="10" height="10" fill="${X(it.b.color)}"/><text x="${lx + 14}" y="71.5" font-size="13" fill="${X(dim)}">${X(it.t)}</text>`
                );
                lx += it.w;
            });
            let y = 92;
            const barX = W - padX - 250,
                barW = 160;
            list.forEach((r, i) => {
                const rank = i + 1,
                    b = blocOf(r.bloc),
                    ideo = ideoOf(b, r.ideo);
                const mv = r.prevRank ? r.prevRank - rank : 0;
                let g = '';
                if (r.self)
                    g += `<rect x="${padX}" y="${y}" width="${W - padX * 2}" height="${rowH}" fill="${X(acc)}" opacity=".12"/>`;
                g += `<rect x="${padX}" y="${y}" width="5" height="${rowH}" fill="${X(b.color)}"/>`;
                g += `<text x="${padX + 30}" y="${y + rowH / 2 + 6}" font-size="18" fill="${rank <= 5 ? '#e0b030' : X(dim)}" text-anchor="middle">${rank}</text>`;
                const src = flagSrc(r);
                if (src)
                    g += `<image href="${X(src)}" x="${padX + 52}" y="${y + rowH / 2 - 12}" width="36" height="24" preserveAspectRatio="xMidYMid slice"/><rect x="${padX + 52}" y="${y + rowH / 2 - 12}" width="36" height="24" fill="none" stroke="#7f7f7f" stroke-opacity=".35"/>`;
                else
                    g += `<text x="${padX + 70}" y="${y + rowH / 2 + 7}" font-size="20" text-anchor="middle">${X(r.flag || '🏳')}</text>`;
                const nameX = padX + 102,
                    nameMax = barX - nameX - 16;
                const nm = clip(rowName(r), 17, nameMax);
                g += `<text x="${nameX}" y="${y + (ideo ? 21 : rowH / 2 + 6)}" font-size="17" fill="${X(text)}">${X(nm)}</text>`;
                if (ideo)
                    g += `<text x="${nameX}" y="${y + 38}" font-size="11.5" fill="${X(dim)}">${X(clip(ideo.name, 11.5, nameMax))}</text>`;
                const pct = Math.max(2, Math.min(100, Number(r.score) || 0));
                g += `<rect x="${barX}" y="${y + rowH / 2 - 4.5}" width="${barW}" height="9" fill="#7f7f7f" opacity=".2"/><rect x="${barX}" y="${y + rowH / 2 - 4.5}" width="${(barW * pct) / 100}" height="9" fill="${X(b.color)}"/>`;
                g += `<text x="${barX + barW + 46}" y="${y + rowH / 2 + 6}" font-size="17" fill="${X(text)}" text-anchor="end">${Number(r.score) || 0}</text>`;
                if (mv || r.prevRank)
                    g += `<text x="${W - padX - 6}" y="${y + rowH / 2 + 5}" font-size="13" fill="${mv > 0 ? '#3fbf7f' : mv < 0 ? '#e05555' : X(dim)}" text-anchor="end">${mv > 0 ? '▲' + mv : mv < 0 ? '▼' + -mv : '–'}</text>`;
                g += `<rect x="${padX}" y="${y + rowH}" width="${W - padX * 2}" height="1" fill="${X(line)}"/>`;
                parts.push(g);
                y += rowH + 1;
            });
            const H = y + 24;
            return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="${X(FONT)}"><rect width="${W}" height="${H}" fill="${X(bg)}"/>${HemiGameUI.joinViews(parts, '')}</svg>`;
        }

        // ---- 세력 변화 도표: 화면의 SVG에 계산된 스타일을 박아 넣어 홀로 서게 ----
        function histSvg(svgEl) {
            const panel = document.getElementById('dispPanelTimeline') || document.body;
            const bg = cssVar(panel, '--m-surface', '') || (isModernTheme() ? '#fff' : '#0a0c10');
            const text = cssVar(panel, '--hist-text', '#ddd');
            const clone = svgEl.cloneNode(true);
            const PROPS = [
                'rx',
                'fill',
                'fill-opacity',
                'stroke',
                'stroke-width',
                'stroke-dasharray',
                'stroke-opacity',
                'opacity',
                'font-size',
                'font-weight',
                'paint-order',
                'text-anchor',
                'dominant-baseline',
                'letter-spacing',
            ];
            const src = [svgEl, ...svgEl.querySelectorAll('*')],
                dst = [clone, ...clone.querySelectorAll('*')];
            src.forEach((el, i) => {
                const t = dst[i];
                if (!t || el.tagName === 'defs' || el.closest('defs')) return;
                const cs = getComputedStyle(el);
                const st = PROPS.map((p) => {
                    const v = cs.getPropertyValue(p);
                    return v ? `${p}:${v}` : '';
                })
                    .filter(Boolean)
                    .join(';');
                t.setAttribute('style', st + ';font-family:' + FONT.replace(/"/g, "'"));
                t.removeAttribute('class');
            });
            const w = Number(svgEl.getAttribute('width')) || svgEl.getBoundingClientRect().width,
                h = Number(svgEl.getAttribute('height')) || svgEl.getBoundingClientRect().height;
            const title = document.getElementById('histHistTitle')?.textContent || i18n('sim.history.196');
            const head = 44;
            clone.setAttribute('x', 0);
            clone.setAttribute('y', head);
            clone.setAttribute('width', w);
            clone.setAttribute('height', h);
            return (
                `<svg xmlns="http://www.w3.org/2000/svg" width="${w + 24}" height="${h + head + 16}" viewBox="-12 0 ${w + 24} ${h + head + 16}" font-family="${X(FONT)}"><rect x="-12" width="${w + 24}" height="${h + head + 16}" fill="${X(bg)}"/>` +
                `<text x="0" y="28" font-size="18" font-weight="800" fill="${X(text)}">${X([nationName(), title].filter(Boolean).join(' · '))}</text>${new XMLSerializer().serializeToString(clone)}</svg>`
            );
        }

        function histExportMarkup(el, format) {
            const kind = el && el.dataset.exportKind;
            pickFont(format);
            if (kind === 'histwiki')
                return ctx.ui.wikiView === 'out'
                    ? { svg: wikiOutSvg(wikiData(ctx.ui.wikiChamber)), name: 'wikibox_out' }
                    : { svg: wikiSvg(wikiData(ctx.ui.wikiChamber)), name: 'wikibox' };
            if (kind === 'histrank') return { svg: rankSvg(), name: 'ranking' };
            if (kind === 'histchart')
                return { svg: histSvg(el), name: ctx.ui.histView === 'lineage' ? 'party_lineage' : 'seat_history' };
            return null;
        }
        function dl(href, filename) {
            const a = document.createElement('a');
            a.href = href;
            a.download = filename;
            document.body.appendChild(a);
            a.click();
            a.remove();
        }
        // SVG를 PNG · JPG로 — 글자(<text>)를 빼고 도형 · 그림만 구운 뒤, 같은 자리에 캔버스로 글자를 쓴다.
        // (SVG를 <img>로 구우면 그 안에서는 페이지의 웹 글꼴을 쓸 수 없어 기본 글꼴이 되지만, 캔버스는 페이지 글꼴을 쓴다)
        async function rasterize(svgMarkup, scale, jpg) {
            const holder = document.createElement('div');
            holder.style.cssText = 'position:fixed;left:-100000px;top:0;pointer-events:none;'; // 화면 밖 — 글자 자리 · 계산된 스타일만 읽는다
            const doc = new DOMParser().parseFromString(svgMarkup, 'image/svg+xml');
            if (doc.documentElement.localName !== 'svg') throw new Error('Invalid SVG export');
            holder.appendChild(document.importNode(doc.documentElement, true));
            document.body.appendChild(holder);
            const root = holder.querySelector('svg');
            const W = Number(root.getAttribute('width')) || root.getBoundingClientRect().width;
            const H = Number(root.getAttribute('height')) || root.getBoundingClientRect().height;
            const rr = root.getBoundingClientRect();
            const kx = W / (rr.width || W),
                ky = H / (rr.height || H);
            const texts = [...root.querySelectorAll('text')]
                .map((t) => {
                    const cs = getComputedStyle(t);
                    const m = t.getScreenCTM();
                    const p = root.createSVGPoint();
                    p.x = parseFloat(t.getAttribute('x')) || 0;
                    p.y = parseFloat(t.getAttribute('y')) || 0;
                    const q = m ? p.matrixTransform(m) : p;
                    const k = m ? Math.hypot(m.a, m.b) : 1;
                    let opacity = 1;
                    for (let e = t; e && e !== holder; e = e.parentElement)
                        opacity *= parseFloat(getComputedStyle(e).opacity);
                    return cs.visibility === 'hidden' || cs.display === 'none'
                        ? null
                        : {
                              x: (q.x - rr.left) * kx,
                              y: (q.y - rr.top) * ky,
                              text: t.textContent,
                              size: (parseFloat(cs.fontSize) || 16) * k,
                              weight: cs.fontWeight || '400',
                              fill: cs.fill,
                              fillOpacity: Number(cs.fillOpacity || 1) * opacity,
                              anchor: cs.textAnchor,
                              spacing: parseFloat(cs.letterSpacing) || 0,
                              stroke: cs.stroke,
                              strokeWidth: parseFloat(cs.strokeWidth) || 0,
                              strokeOpacity: Number(cs.strokeOpacity || 1) * opacity,
                              strokeFirst: /^stroke/.test(cs.paintOrder || ''),
                          };
                })
                .filter(Boolean);
            root.querySelectorAll('text').forEach((t) => t.remove());
            const bare = new XMLSerializer().serializeToString(root);
            holder.remove();
            const img = new Image();
            await new Promise((ok, bad) => {
                img.onload = ok;
                img.onerror = () => bad(new Error(i18n('sim.history.imgFail')));
                img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(bare);
            });
            const c = document.createElement('canvas');
            c.width = Math.round(W * scale);
            c.height = Math.round(H * scale);
            const ctx = c.getContext('2d');
            if (jpg) {
                ctx.fillStyle = '#fff';
                ctx.fillRect(0, 0, c.width, c.height);
            }
            ctx.drawImage(img, 0, 0, c.width, c.height);
            ctx.scale(scale, scale);
            ctx.textBaseline = 'alphabetic';
            texts.forEach((t) => {
                if (!t.text) return;
                ctx.font = `${t.weight} ${t.size}px ${FONT}`;
                ctx.textAlign = t.anchor === 'middle' ? 'center' : t.anchor === 'end' ? 'right' : 'left';
                try {
                    ctx.letterSpacing = t.spacing ? `${t.spacing}px` : '0px';
                } catch (e) {
                    /* 지원 안 함 */
                }
                const paintStroke = () => {
                    if (t.stroke && t.stroke !== 'none' && t.strokeWidth > 0) {
                        ctx.globalAlpha = t.strokeOpacity;
                        ctx.strokeStyle = t.stroke;
                        ctx.lineWidth = t.strokeWidth;
                        ctx.lineJoin = 'round';
                        ctx.strokeText(t.text, t.x, t.y);
                    }
                };
                if (t.strokeFirst) paintStroke();
                if (t.fill && t.fill !== 'none') {
                    ctx.globalAlpha = t.fillOpacity;
                    ctx.fillStyle = t.fill;
                    ctx.fillText(t.text, t.x, t.y);
                }
                if (!t.strokeFirst) paintStroke();
                ctx.globalAlpha = 1;
            });
            return c;
        }
        async function histExport(el, format) {
            pickFont(format);
            await loadExportFont();
            const m = histExportMarkup(el, format);
            if (!m) return;
            const stamp = typeof formatKstTimestampCompact === 'function' ? formatKstTimestampCompact() : Date.now();
            const base = `${m.name}_${stamp}`;
            if (format === 'svg') {
                const url = URL.createObjectURL(new Blob([m.svg], { type: 'image/svg+xml;charset=utf-8' }));
                dl(url, `${base}.svg`);
                setTimeout(() => URL.revokeObjectURL(url), 2000);
                return;
            }
            const scale =
                typeof viewState.exportScale !== 'undefined' && [1, 2, 3].includes(viewState.exportScale)
                    ? viewState.exportScale
                    : 2;
            const c = await rasterize(m.svg, scale, format === 'jpg');
            dl(c.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.95), `${base}.${format}`);
        }
        // 우클릭: 이 세 화면이면 본 화면의 "내보내기..." 메뉴를 띄우되 대상을 우리 것으로 (본 화면의 svg 우클릭 처리보다 먼저)
        document.addEventListener(
            'contextmenu',
            (e) => {
                const t = e.target;
                let el = null,
                    kind = '';
                if (t.closest && t.closest('#histWikiWrap .nbx2')) {
                    el = t.closest('#histWikiWrap .nbx2');
                    kind = 'histwiki';
                } else if (t.closest && t.closest('#histRankWrap .hist-rk')) {
                    el = t.closest('#histRankWrap .hist-rk');
                    kind = 'histrank';
                } else if (t.closest && t.closest('#histHistWrap')) {
                    el = document.querySelector('#histHistWrap svg.hist-hist');
                    kind = 'histchart';
                }
                if (!el) return;
                e.preventDefault();
                e.stopPropagation();
                el.dataset.exportKind = kind;
                try {
                    viewState.canvasExportTarget = el;
                } catch (err) {
                    return;
                }
                const menu = document.getElementById('canvasExportMenu');
                if (!menu) return;
                menu.style.display = 'block';
                try {
                    positionFloatingBox(menu, e.clientX, e.clientY);
                } catch (err) {
                    menu.style.left = e.clientX + 'px';
                    menu.style.top = e.clientY + 'px';
                }
            },
            true
        );
        // 옵션 창: 머리(국기 · 국가명 · 날짜) · 통계 칸은 이 그림들에 맞지 않아 숨김 (내각 카드와 같은 방식)
        const origOpenExport = window.openExportDialog;
        if (typeof origOpenExport === 'function') {
            window.openExportDialog = function () {
                const r = origOpenExport.apply(this, arguments);
                try {
                    if (String(viewState.canvasExportTarget?.dataset?.exportKind || '').startsWith('hist')) {
                        const sec = document.getElementById('exportHeaderStatsSection');
                        if (sec) sec.style.display = 'none';
                    }
                } catch (e) {
                    /* 없음 */
                }
                return r;
            };
        }
        const origExportAt = window.exportVisualElementAt;
        if (typeof origExportAt === 'function') {
            window.exportVisualElementAt = function (target, includeStats, format) {
                if (String(target?.dataset?.exportKind || '').startsWith('hist')) return histExport(target, format);
                return origExportAt.apply(this, arguments);
            };
        }

        // 다른 화면(경제 — js/economy.js)도 같은 방식으로 PNG · JPG를 굽게 — 화면 글꼴로 글자를 따로 씀
        window.HemiExportKit = {
            rasterize,
            async prepareFont() {
                pickFont();
                await loadExportFont();
            },
            get font() {
                return FONT;
            },
        };
        return { textW };
    };
})();
