// ==============================================
// INDEX PAGE: year tabs and the current-section marker in the navigation.
// Needs shared.js (initMobileMenu, initFooterYear).
// ==============================================

document.addEventListener('DOMContentLoaded', () => {
    initMobileMenu();
    initFooterYear();
    initYearTabs();
    initSectionMarker();
});

/**
 * Year tabs in Education, as in the WAI-ARIA tabs pattern: click or arrow keys
 * (Left, Right, Home, End) select a tab, and only the selected tab is in the
 * tab order. Without JavaScript, CSS hides the tab list and every year shows.
 */
function initYearTabs() {
    const tablist = document.querySelector('[role="tablist"]');
    if (!tablist) return;

    const tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
    const panelOf = (tab) => document.getElementById(tab.getAttribute('aria-controls'));

    function select(tab, moveFocus) {
        tabs.forEach((t) => {
            const selected = t === tab;
            t.setAttribute('aria-selected', String(selected));
            t.tabIndex = selected ? 0 : -1;
            const panel = panelOf(t);
            if (panel) panel.hidden = !selected;
        });
        if (moveFocus) tab.focus();
    }

    tabs.forEach((tab) => tab.addEventListener('click', () => select(tab, false)));

    tablist.addEventListener('keydown', (event) => {
        const index = tabs.indexOf(document.activeElement);
        if (index < 0) return;
        const last = tabs.length - 1;
        const target = {
            ArrowRight: tabs[index === last ? 0 : index + 1],
            ArrowLeft: tabs[index === 0 ? last : index - 1],
            Home: tabs[0],
            End: tabs[last]
        }[event.key];
        if (!target) return;
        event.preventDefault();
        select(target, true);
    });

    select(tabs.find((t) => t.getAttribute('aria-selected') === 'true') || tabs[0], false);
}

/**
 * Marks the section in view with aria-current="true" in the sidebar and the
 * mobile menu. The current section is the last one whose top has passed the
 * line at 30% of the viewport height. Exceptions, for short sections:
 * - The section in the URL wins while its top is above the line, or while the
 *   page is at its end and cannot scroll that section up to the line.
 * - The first section wins at the top of the page, the last one at the end.
 */
function initSectionMarker() {
    const links = Array.from(document.querySelectorAll('.side-nav a[href^="#"], .mobile-menu a[href^="#"]'));
    const ids = [...new Set(links.map((a) => a.hash.slice(1)))];
    const sections = ids.map((id) => document.getElementById(id)).filter(Boolean);
    if (!sections.length) return;

    let current = null;
    let queued = false;

    function update() {
        queued = false;
        const line = window.innerHeight * 0.3;
        const top = (section) => section.getBoundingClientRect().top;
        const atEnd = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2;
        const linked = sections.find((section) => `#${section.id}` === window.location.hash);
        let active = sections[0];
        if (linked && top(linked) >= 0 && (top(linked) <= line || atEnd)) {
            active = linked;
        } else if (atEnd) {
            active = sections[sections.length - 1];
        } else if (window.scrollY > 2) {
            sections.forEach((section) => {
                if (top(section) <= line) active = section;
            });
        }
        if (active.id === current) return;
        current = active.id;
        links.forEach((a) => {
            if (a.hash === `#${current}`) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
        });
    }

    const schedule = () => {
        if (!queued) {
            queued = true;
            requestAnimationFrame(update);
        }
    };

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    window.addEventListener('hashchange', schedule);
    update();
}
