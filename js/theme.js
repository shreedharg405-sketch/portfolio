// Permanent Dark Theme Module — Atmospheric Golden-Mocha Aesthetic
'use strict';

(function lockDarkTheme() {
    document.documentElement.setAttribute('data-theme', 'dark');
    document.documentElement.classList.add('dark');
    try {
        localStorage.setItem('portfolio_theme', 'dark');
    } catch (e) {}
})();
