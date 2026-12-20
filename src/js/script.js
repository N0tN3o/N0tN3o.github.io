document.addEventListener('DOMContentLoaded', () => {
    // ==============================================
    // SHARED INITIALISERS
    // ==============================================
    initMobileNav();
    initBackToTop();
    initFooterYear();

    // ==============================================
    // ELEMENT REFERENCES
    // ==============================================
    const progressBar = document.getElementById('progressBar');
    const yearTabs = document.querySelectorAll('.year-tab');
    const yearContents = document.querySelectorAll('.year-content');

    // In-page links use native anchors: CSS scroll-behavior gives smooth
    // scrolling (off for reduced motion), and the browser moves focus and
    // updates the URL hash.

    // ==============================================
    // SCROLL PROGRESS BAR
    // ==============================================
    if (progressBar) {
        window.addEventListener('scroll', () => {
            const scrollTop = document.documentElement.scrollTop;
            const scrollHeight = document.documentElement.scrollHeight - document.documentElement.clientHeight;
            progressBar.style.width = (scrollTop / scrollHeight) * 100 + '%';
        });
    }

    // ==============================================
    // ACADEMIC YEAR TABS
    // ==============================================
    yearTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const year = tab.getAttribute('data-year');
            yearTabs.forEach(t => {
                t.classList.toggle('active', t === tab);
                t.setAttribute('aria-selected', t === tab);
            });
            yearContents.forEach(content => {
                content.classList.toggle('active', content.getAttribute('data-year') === year);
            });
        });
    });

    // ==============================================
    // STICKY YEAR TABS (dynamic top offset)
    // Activates on screens <= 768px only
    // ==============================================
    const yearTabsEl = document.querySelector('.year-tabs');

    function updateStickyTabs() {
        if (!yearTabsEl) return;

        if (window.innerWidth <= 768) {
            const nav = document.getElementById('navbar');
            const navHeight = nav ? nav.offsetHeight : 56;
            document.documentElement.style.setProperty('--nav-height', navHeight + 'px');
            yearTabsEl.classList.add('sticky');
        } else {
            yearTabsEl.classList.remove('sticky');
        }
    }

    updateStickyTabs();
    window.addEventListener('resize', updateStickyTabs);

    // ==============================================
    // SECTION FADE-IN ON SCROLL
    // ==============================================
    const revealSections = document.querySelectorAll('.section');

    if ('IntersectionObserver' in window) {
        const fadeObserver = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    entry.target.classList.add('visible');
                }
            });
        }, { threshold: 0.1 });

        revealSections.forEach(section => fadeObserver.observe(section));
    } else {
        revealSections.forEach(section => section.classList.add('visible'));
    }

    // ==============================================
    // ACTIVE NAV LINK HIGHLIGHTING
    // ==============================================
    const sections = document.querySelectorAll('.section');
    const navLinkItems = document.querySelectorAll('.nav-links a[href^="#"]');

    const highlightNavOnScroll = () => {
        let current = '';
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            if (window.scrollY >= sectionTop - 200) {
                current = section.getAttribute('id');
            }
        });

        navLinkItems.forEach(link => {
            link.classList.remove('active');
            if (link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    };

    window.addEventListener('scroll', highlightNavOnScroll);
});