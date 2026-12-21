/*
 * theme.js: apply the colour theme before the first paint, and run the theme switch.
 *
 * Load it in <head> without defer, so the page never flashes in the wrong theme.
 *
 * Themes: dark, light, hc-dark, hc-light (see src/css/site.css).
 * - A choice from the theme switch is saved in localStorage and wins.
 * - With no saved choice, the theme follows the system settings
 *   (prefers-color-scheme and prefers-contrast), also when they change.
 * - Buttons with data-theme-choice="<theme>" set the theme. The script keeps
 *   their aria-pressed state in step with the current theme.
 */
(function () {
    'use strict';

    // Theme id -> colour for <meta name="theme-color"> (the browser chrome).
    var THEMES = {
        'dark': '#0e1014',
        'light': '#f7f8fa',
        'hc-dark': '#000000',
        'hc-light': '#ffffff'
    };
    var STORAGE_KEY = 'portfolio-theme';

    // The site had 12 themes before. A visitor's old choice maps to the closest new theme.
    var LEGACY = {
        'slate-dark': 'dark',
        'pitch-black': 'dark',
        'midnight-purple': 'dark',
        'ocean-deep': 'dark',
        'forest-dark': 'dark',
        'warm-dark': 'dark',
        'mono-dark': 'dark',
        'high-contrast-dark': 'hc-dark',
        'light-clean': 'light',
        'light-warm': 'light',
        'light-sage': 'light',
        'high-contrast-light': 'hc-light'
    };

    var root = document.documentElement;

    function savedTheme() {
        try {
            var value = localStorage.getItem(STORAGE_KEY);
            if (value && LEGACY[value]) value = LEGACY[value];
            return Object.prototype.hasOwnProperty.call(THEMES, value) ? value : null;
        } catch (err) {
            return null; // Storage is blocked: follow the system settings.
        }
    }

    function saveTheme(id) {
        try {
            localStorage.setItem(STORAGE_KEY, id);
        } catch (err) {
            // Storage is blocked: the choice applies to this page view only.
        }
    }

    function query(media) {
        return window.matchMedia ? window.matchMedia(media) : null;
    }

    function matches(media) {
        var list = query(media);
        return Boolean(list && list.matches);
    }

    function systemTheme() {
        var base = matches('(prefers-color-scheme: light)') ? 'light' : 'dark';
        return matches('(prefers-contrast: more)') ? 'hc-' + base : base;
    }

    function applyTheme(id) {
        root.setAttribute('data-theme', id);
        var meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', THEMES[id]);
        var buttons = document.querySelectorAll('[data-theme-choice]');
        for (var i = 0; i < buttons.length; i++) {
            buttons[i].setAttribute('aria-pressed', String(buttons[i].getAttribute('data-theme-choice') === id));
        }
    }

    // Marks JavaScript as available. CSS shows the theme switch, the menu button
    // and the year tabs only under html.js.
    root.classList.add('js');
    applyTheme(savedTheme() || systemTheme());

    function init() {
        applyTheme(root.getAttribute('data-theme'));

        document.addEventListener('click', function (event) {
            var button = event.target.closest && event.target.closest('[data-theme-choice]');
            if (!button) return;
            var id = button.getAttribute('data-theme-choice');
            if (!Object.prototype.hasOwnProperty.call(THEMES, id)) return;
            saveTheme(id);
            applyTheme(id);
        });

        ['(prefers-color-scheme: light)', '(prefers-contrast: more)'].forEach(function (media) {
            var list = query(media);
            if (!list || !list.addEventListener) return;
            list.addEventListener('change', function () {
                if (!savedTheme()) applyTheme(systemTheme());
            });
        });
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})();
