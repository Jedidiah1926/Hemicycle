// ===== 보관한 프리셋 목록 =====
// 본편에서 뺀 내장 프리셋. 앱에는 묶이지 않고(package.json의 build.files) 어느 화면도 이 파일을 부르지 않는다.
// 다시 싣는 법: 파일을 presets/로 옮기고, 아래 항목과 크기를 js/presets.js의 BUILTIN · SCRIPT_BYTES로 옮긴 뒤 script 경로를 고친다.
// 싣기 전에 그림의 이용 조건을 확인한다 (docs/qa/preset-images.csv).
(function () {
    'use strict';

    window.HEMI_EXTRA_PRESETS = {
        list: [
            {
                id: 'builtin:japan',
                title: i18n('presets.japan.title'),
                description: i18n('presets.by', { author: 'sushdjr0106' }),
                date: i18n('presets.japan.date'),
                author: 'sushdjr0106',
                script: 'presets-archive/japan.js',
                langs: { en: { script: 'presets-archive/japan.en.js' } },
            },
            {
                id: 'builtin:germany',
                title: i18n('presets.germany.title'),
                description: i18n('presets.by', { author: 'ttorri' }),
                date: '',
                author: 'ttorri',
                script: 'presets-archive/germany.js',
                langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
            },
            {
                id: 'builtin:korea',
                badge: 'updated', // 목록의 노란 표시 — 'new' 신규! · 'updated' 업데이트!
                title: i18n('presets.korea.title'),
                description: i18n('presets.by', { author: '왕조명 & ttorri' }),
                date: i18n('presets.korea.date'),
                author: '왕조명 & ttorri',
                // 함께 만든 프리셋 — 목록에서 이름에 밑줄, 마우스를 올리면 그 사람이 만든 부분
                credits: [
                    { name: '왕조명', work: [i18n('presets.korea.credit.a1'), i18n('presets.korea.credit.a2'), i18n('presets.korea.credit.a3'), i18n('presets.korea.credit.a4'), i18n('presets.korea.credit.a5')] },
                    { name: 'ttorri', work: [i18n('presets.korea.credit.b1'), i18n('presets.korea.credit.b2'), i18n('presets.korea.credit.b3'), i18n('presets.korea.credit.b4'), i18n('presets.korea.credit.b5'), i18n('presets.korea.credit.b6'), i18n('presets.korea.credit.b7'), i18n('presets.korea.credit.b8')] },
                ],
                script: 'presets-archive/korea.js',
                langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
            },
            {
                id: 'builtin:korea2024',
                title: i18n('presets.korea2024.title'),
                description: i18n('presets.by', { author: '스노든' }),
                date: i18n('presets.korea2024.date'),
                author: '스노든',
                script: 'presets-archive/korea2024.js',
                langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
            },
            {
                id: 'builtin:korea2000',
                badge: 'new', // 목록의 노란 표시 — 'new' 신규! · 'updated' 업데이트!
                title: i18n('presets.korea2000.title'),
                description: i18n('presets.by', { author: '사세공' }),
                date: i18n('presets.korea2000.date'),
                author: '사세공',
                script: 'presets-archive/korea2000.js',
                langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
            },
            {
                id: 'builtin:uk',
                title: i18n('presets.uk.title'),
                description: i18n('presets.by', { author: 'ttorri' }),
                date: i18n('presets.uk.date'),
                author: 'ttorri',
                script: 'presets-archive/uk.js',
                langs: {}, // 영어 데이터 파일은 아직 없음 — 한국어 데이터로 열림
            },
        ],
        bytes: {
            'presets-archive/germany.js': 1083881,
            'presets-archive/japan.en.js': 3427385,
            'presets-archive/japan.js': 4997086,
            'presets-archive/korea.js': 3657485,
            'presets-archive/korea2000.js': 1125708,
            'presets-archive/korea2024.js': 4625363,
            'presets-archive/uk.js': 3113679,
        },
    };
})();
