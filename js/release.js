// Browser builds show the launch target. Packaged Windows and Steam builds use Electron's version.
(() => {
    const packaged = window.hemicycleDesktop?.packagedVersion;
    const version = packaged || '1.0.0';
    const label = version.replace(/^(\d+\.\d+)\.0$/, '$1');
    window.HemiRelease = Object.freeze({ version, label, shipping: !!packaged && !version.includes('-') });
})();
