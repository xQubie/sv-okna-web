(() => {
    const standalone = matchMedia('(display-mode: standalone)');
    function applyDisplayMode() {
        document.documentElement.dataset.display = standalone.matches || navigator.standalone === true
            ? 'standalone' : 'browser';
    }
    applyDisplayMode();
    standalone.addEventListener('change', applyDisplayMode);
    function apply() {
        const color = '#eae8e4';
        try {
            const tg = window.Telegram?.WebApp;
            if (tg?.initData) {
                tg.setHeaderColor(color);
                tg.setBackgroundColor(color);
                tg.setBottomBarColor?.(color);
            }
        } catch { /* The Telegram bridge is optional in Safari. */ }
    }
    window.warehouseTheme = { apply };
    apply();
})();
