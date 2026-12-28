HemiGameUI.roadmap(document.getElementById('releaseHub'), {
    target: '1.0', shipping: HemiRelease.shipping,
    english: getLang() === 'en',
    archive: window.roadmapData,
    exit: () => { if (window.parent !== window) window.parent.closeRoadmap?.(); }
});
