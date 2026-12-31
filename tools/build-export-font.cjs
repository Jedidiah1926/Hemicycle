#!/usr/bin/env node
// SVG로 내보낸 의석 그림에 넣을 네오둥근모 — fonts/neodgm/neodgm.woff2를 글자(base64)로 담은 js/export-font.js를 만든다.
// 앱(file://)에서는 화면이 폰트 파일의 내용을 읽을 수 없어서 스크립트로 둔다. 내보낼 때만 읽는다 (js/game/canvas-export.js).
//   node tools/build-export-font.cjs [--check]
'use strict';
const fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..'), OUT = path.join(ROOT, 'js', 'export-font.js');
const text = `// 자동 생성 (tools/build-export-font.cjs) — 직접 고치지 말 것\n// 네오둥근모 (NeoDunggeunmo) — Copyright (c) 2020, Eunbin Jeong (Dalgona.), SIL Open Font License 1.1 (fonts/neodgm/LICENSE.txt)\nwindow.HemiExportFont = 'data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'fonts', 'neodgm', 'neodgm.woff2')).toString('base64')}';\n`;
if (!process.argv.includes('--check')) fs.writeFileSync(OUT, text);
else if (!fs.existsSync(OUT) || fs.readFileSync(OUT, 'utf8') !== text) { console.error('js/export-font.js가 폰트와 다릅니다 — node tools/build-export-font.cjs'); process.exit(1); }
