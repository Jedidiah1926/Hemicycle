HemiGameUI.roadmap(document.getElementById('releaseHub'), {
    banner: { title: i18n('roadmap.launch.title'),
        description: HemiRelease.shipping ? i18n('roadmap.launch.released') : i18n('roadmap.launch.description') },
    target: '1.0', shipping: HemiRelease.shipping,
    english: getLang() === 'en',
    archive: window.roadmapData.map(entry => getLang() === 'en' && entry.en ? { ...entry, ...entry.en } : entry),
    exit: () => { if (window.parent !== window) window.parent.closeRoadmap?.(); }
});
