// ===== 저장 창의 "백업에서 복구" — 지금 세이브의 자동 백업 목록 (js/game/save-slots.js) =====
window.HemiSaveBackupList = (function () {
    function close() {
        const box = document.getElementById('saveBackupList');
        if (box && box.firstChild) HemiGameUI.clearView(box);
    }
    async function toggle() {
        const box = document.getElementById('saveBackupList');
        if (!box) return;
        if (box.firstChild) {
            close();
            return;
        }
        const id = localState.activeSlotId;
        if (!id) return;
        const list = await listSaveBackups(id);
        if (id !== localState.activeSlotId) return;
        const rows = list.map((b) => (
            <button
                type="button"
                className="add-btn"
                data-backup={b.id}
                style={{ marginTop: '6px', padding: '6px 10px', fontSize: '0.8rem', textAlign: 'left' }}
                onClick={() =>
                    showCustomConfirm(i18n('sim.backup.confirm', { time: new Date(b.at).toLocaleString(document.documentElement.lang || 'ko') }), () =>
                        restoreSaveBackup(id, b.id)
                    )
                }
            >
                {new Date(b.at).toLocaleString(document.documentElement.lang || 'ko')} ·{' '}
                {i18n(b.kind === 'upgrade' ? 'sim.backup.kindUpgrade' : 'sim.backup.kindAuto')}
            </button>
        ));
        HemiGameUI.surface(
            box,
            <div style={{ display: 'flex', flexDirection: 'column' }}>
                {rows.length ? (
                    rows
                ) : (
                    <div style={{ color: '#666', fontSize: '0.75rem', marginTop: '6px' }}>
                        {i18n('sim.backup.none')}
                    </div>
                )}
            </div>
        );
    }
    return { toggle, close };
})();
