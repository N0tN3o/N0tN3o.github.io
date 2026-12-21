// ==============================================
// EVERY PAGE WITH A FOOTER: mobile menu, footer year, service worker.
// Load it with defer. It starts by itself.
// ==============================================

/**
 * Mobile menu (below 1024px): a disclosure button that shows the section links.
 * Escape, a click outside, a link click, or focus leaving the menu closes it.
 */
function initMobileMenu() {
    const button = document.getElementById('menuBtn');
    const menu = document.getElementById('mobileMenu');
    if (!button || !menu) return;

    const isOpen = () => button.getAttribute('aria-expanded') === 'true';

    function setOpen(open) {
        button.setAttribute('aria-expanded', String(open));
        menu.hidden = !open;
    }

    button.addEventListener('click', () => setOpen(!isOpen()));

    menu.addEventListener('click', (event) => {
        if (event.target.closest('a')) setOpen(false);
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && isOpen()) {
            setOpen(false);
            button.focus();
        }
    });

    document.addEventListener('click', (event) => {
        if (isOpen() && !menu.contains(event.target) && !button.contains(event.target)) setOpen(false);
    });

    menu.addEventListener('focusout', (event) => {
        const next = event.relatedTarget;
        if (next && !menu.contains(next) && next !== button) setOpen(false);
    });

    // The menu exists only in the narrow layout: close it when the window widens.
    // Safari before 14 has only the older addListener().
    const desktop = window.matchMedia('(min-width: 1024px)');
    const onWiden = (event) => {
        if (event.matches) setOpen(false);
    };
    if (desktop.addEventListener) desktop.addEventListener('change', onWiden);
    else if (desktop.addListener) desktop.addListener(onWiden);
}

/**
 * Dynamic footer year.
 */
function initFooterYear() {
    const footerYear = document.getElementById('footerYear');
    if (footerYear) footerYear.textContent = new Date().getFullYear();
}

document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initFooterYear();
});

/**
 * Service worker: offline support (see sw.js).
 */
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
            console.warn('Service worker registration failed:', err);
        });
    });
}
