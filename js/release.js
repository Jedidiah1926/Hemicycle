// Browser builds show the development version. Packaged Windows and Steam builds use Electron's version.
(() => {
    const packaged = window.hemicycleDesktop?.packagedVersion;
    const development = '0.73.0';
    const version = packaged || '1.0.0';
    const label = version.replace(/^(\d+\.\d+)\.0$/, '$1');
    window.HemiRelease = Object.freeze({ version, label, development, current: packaged || development, shipping: !!packaged && !version.startsWith('0.') && !version.includes('-') });
})();
