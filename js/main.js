// All classic modules finish registering their adapters before load.
// 시작이 실패해도 빈 화면으로 멈추지 않고 알린다. 저장된 세이브는 건드리지 않는다.
window.onload = () => {
    try { bootGame(); }
    catch(e) {
        localState.activeSlotId = null; // 덜 열린 화면을 세이브에 자동저장하지 않게
        HemiGameUI.recordFault('script', e, 'boot');
        console.error('[시작]', e);
        window.HemiLoad?.done();
        HemiGameUI.faultDialog(i18n('fault.boot'));
    }
};
