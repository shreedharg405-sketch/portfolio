// Permanent Dark Theme Module — Industrial Palette (#000000, #464646, #9C9A9A, #A35E47)
'use strict';

(function lockDarkTheme() {
    const root = document.documentElement;
    root.setAttribute('data-theme', 'dark');
    root.classList.remove('light');
    root.classList.add('dark');
    try {
        localStorage.setItem('portfolio_theme', 'dark');
    } catch (e) {}
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', '#000000');
    }
})();
