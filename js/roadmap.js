// Pre-launch history is preserved under its original identifiers, apart from future plans.
HemiGameUI.roadmap(document.getElementById('releaseHub'), {
    target: HemiRelease.label, shipping: HemiRelease.shipping,
    english: getLang() === 'en',
    archive: Object.values(window.roadmapData).flatMap(group => group.cards).filter(card => card.status !== 'future'),
    exit: () => { if (window.parent !== window) window.parent.closeRoadmap?.(); }
});
