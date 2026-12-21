/*
 * cv.js: build the CV from the content of index.html.
 *
 * The site is the single source of truth for the CV. This script fetches
 * index.html, reads its content, and renders a print-ready CV into #cv.
 *
 * Hooks: top-level content in index.html carries a data-cv="..." attribute.
 * Fields inside a card or a job entry use the selectors in FIELDS. If a
 * restyle renames one of these classes, update FIELDS. The build stops with
 * an error when a required field is empty, so a broken hook cannot ship.
 *
 * Private copy: cv.html?private=1 adds the contact details from
 * private/cv-contact.json. Git ignores the private/ folder, so the file never
 * deploys and the public site always renders the public CV.
 *
 * Status: <html data-cv-status="loading | ready | error">.
 * scripts/build_cv.py prints the page only when the status is "ready".
 */
(() => {
    'use strict';

    const SOURCE_URL = './index.html';
    const PRIVATE_CONTACT_URL = './private/cv-contact.json';

    // Card facts (<dt> labels) that the CV leaves out to stay within two pages.
    // The card description and result still say what the project is and did.
    const SKIPPED_FACTS = ['How it works', 'Next'];

    // On the site, a card shows its result and folds the role away. The CV
    // lists the facts in this order; other labels follow in page order.
    const FACT_ORDER = ['My role', 'Result', 'Status'];

    const FIELDS = {
        canonical: 'link[rel="canonical"]',
        contactPage: 'a[href$="contact.html"]',
        job: {
            item: '.job',
            date: '.job-when',
            title: 'h3',
            org: '.job-org',
            description: '.job-desc'
        },
        project: {
            title: 'h3',
            client: '.card-client',
            kind: '.card-kind',
            date: '.card-date',
            description: '.card-desc',
            stage: '.stage',
            stageTitle: 'h4',
            facts: 'dl.card-facts',
            tech: '.tags li',
            link: 'a.card-link'
        },
        groupSubtitle: '.section-sub',
        skillCategory: '.skill',
        skillName: 'dt',
        skillItem: 'li',
        block: '.block',
        modules: '#year-1 .block h4, #year-2 .block h4'
    };

    // Content that is only for the site: screen-reader hints and icons.
    const SITE_ONLY = '.visually-hidden, [aria-hidden="true"], svg, script, style';

    const root = document.getElementById('cv');

    function setStatus(status) {
        document.documentElement.dataset.cvStatus = status;
    }

    // ==============================================
    // READING THE SITE
    // ==============================================

    function textOf(node) {
        if (!node) return '';
        const clone = node.cloneNode(true);
        clone.querySelectorAll(SITE_ONLY).forEach((n) => n.remove());
        return clone.textContent.replace(/\s+/g, ' ').trim();
    }

    function required(value, what) {
        const empty = value == null || value === '' || (Array.isArray(value) && value.length === 0);
        if (empty) throw new Error(`index.html has no ${what}.`);
        return value;
    }

    function absoluteUrl(href, base) {
        if (!href) return null;
        try {
            const url = new URL(href, base);
            return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
        } catch {
            return null;
        }
    }

    function displayUrl(href) {
        const url = new URL(href);
        return (url.host.replace(/^www\./, '') + url.pathname)
            .replace(/\.html$/, '')
            .replace(/\/$/, '');
    }

    // Copy inline text with its links and emphasis, but no site-only markup.
    function richText(node, base) {
        const fragment = document.createDocumentFragment();
        if (!node) return fragment;

        const copy = (source, target) => {
            source.childNodes.forEach((child) => {
                if (child.nodeType === Node.TEXT_NODE) {
                    target.append(child.textContent.replace(/\s+/g, ' '));
                    return;
                }
                if (child.nodeType !== Node.ELEMENT_NODE || child.matches(SITE_ONLY)) return;

                const tag = child.tagName.toLowerCase();
                let out = null;
                if (tag === 'a') {
                    const href = absoluteUrl(child.getAttribute('href'), base);
                    if (href) {
                        out = document.createElement('a');
                        out.href = href;
                    }
                } else if (['strong', 'em', 'i', 'b'].includes(tag)) {
                    out = document.createElement(tag);
                } else if (tag === 'span' && child.hasAttribute('lang')) {
                    out = document.createElement('span');
                }
                if (out && child.hasAttribute('lang')) out.lang = child.getAttribute('lang');

                if (out) {
                    copy(child, out);
                    target.append(out);
                } else {
                    copy(child, target);
                }
            });
        };
        copy(node, fragment);

        const first = fragment.firstChild;
        const last = fragment.lastChild;
        if (first && first.nodeType === Node.TEXT_NODE) first.textContent = first.textContent.trimStart();
        if (last && last.nodeType === Node.TEXT_NODE) last.textContent = last.textContent.trimEnd();
        return fragment;
    }


    // Splits after ". " followed by a capital letter. Abbreviations such as
    // "e.g. Python" would also split, so job descriptions avoid them.
    function sentences(text) {
        return text.split(/(?<=[.!?])\s+(?=[A-Z])/).filter(Boolean);
    }

    // Facts from one or more <dl> lists, in FACT_ORDER. A <dt> can sit in a
    // <div> wrapper, so read the dt and dd elements in document order.
    function readFacts(lists, base) {
        const facts = [];
        lists.forEach((dl) => {
            let label = '';
            dl.querySelectorAll('dt, dd').forEach((child) => {
                if (child.tagName.toLowerCase() === 'dt') label = textOf(child);
                else if (!SKIPPED_FACTS.includes(label)) facts.push({ label, content: richText(child, base) });
            });
        });
        const rank = (fact) => {
            const i = FACT_ORDER.indexOf(fact.label);
            return i < 0 ? FACT_ORDER.length : i;
        };
        return facts
            .map((fact, i) => ({ fact, i }))
            .sort((a, b) => rank(a.fact) - rank(b.fact) || a.i - b.i)
            .map(({ fact }) => fact);
    }

    function readProject(card, base) {
        const F = FIELDS.project;
        const title = required(textOf(card.querySelector(F.title)), 'project title (h3) in a project card');
        const description = card.querySelector(F.description);
        required(textOf(description), `description for "${title}"`);
        const link = card.querySelector(F.link);
        const outsideStages = Array.from(card.querySelectorAll(F.facts)).filter((dl) => !dl.closest(F.stage));

        return {
            title,
            client: textOf(card.querySelector(F.client)),
            kind: textOf(card.querySelector(F.kind)),
            date: textOf(card.querySelector(F.date)),
            description: richText(description, base),
            stages: Array.from(card.querySelectorAll(F.stage)).map((stage) => ({
                title: textOf(stage.querySelector(F.stageTitle)),
                intro: Array.from(stage.querySelectorAll(':scope > p')).map((p) => richText(p, base)),
                facts: readFacts(Array.from(stage.querySelectorAll(F.facts)), base)
            })),
            facts: readFacts(outsideStages, base),
            tech: Array.from(card.querySelectorAll(F.tech)).map(textOf),
            link: link ? absoluteUrl(link.getAttribute('href'), base) : null
        };
    }

    function readProjectGroup(grid, base, what) {
        required(grid, `data-cv="${what}"`);
        const subtitle = grid.parentElement && grid.parentElement.querySelector(FIELDS.groupSubtitle);
        return {
            title: required(textOf(subtitle), `subtitle for data-cv="${what}"`),
            projects: required(
                Array.from(grid.querySelectorAll(':scope > article')).map((card) => readProject(card, base)),
                `project cards in data-cv="${what}"`
            )
        };
    }

    function extract(doc, lastModified) {
        const hook = (name) => doc.querySelector(`[data-cv="${name}"]`);
        const hookText = (name) => required(textOf(hook(name)), `text in data-cv="${name}"`);

        const canonical = doc.querySelector(FIELDS.canonical);
        const site = required(
            absoluteUrl(canonical && canonical.getAttribute('href'), window.location.href),
            'canonical URL (<link rel="canonical">)'
        );
        const contactLink = doc.querySelector(FIELDS.contactPage);
        const contactPage = required(
            absoluteUrl(contactLink && contactLink.getAttribute('href'), site),
            'link to contact.html'
        );
        const links = Array.from(required(hook('links'), 'data-cv="links"').querySelectorAll('a[href]'))
            .map((a) => absoluteUrl(a.getAttribute('href'), site))
            .filter(Boolean);

        const jobs = Array.from(required(hook('experience'), 'data-cv="experience"').querySelectorAll(FIELDS.job.item))
            .map((item, i) => {
                const F = FIELDS.job;
                const field = (selector, what) => required(textOf(item.querySelector(selector)), `${what} for job ${i + 1}`);
                return {
                    date: field(F.date, 'date').replace(/\s*[—–-]\s*/g, ' – '),
                    title: field(F.title, 'title'),
                    org: field(F.org, 'organisation'),
                    points: sentences(field(F.description, 'description'))
                };
            });

        const skills = Array.from(required(hook('skills'), 'data-cv="skills"').querySelectorAll(FIELDS.skillCategory))
            .map((category) => ({
                name: required(textOf(category.querySelector(FIELDS.skillName)), 'skill category name'),
                items: required(Array.from(category.querySelectorAll(FIELDS.skillItem)).map(textOf), 'skills in a category')
            }));

        const research = required(hook('research'), 'data-cv="research"');
        const researchCard = research.closest(FIELDS.block);

        const updated = new Date(lastModified || Date.now());

        return {
            site,
            contactPage,
            links,
            name: hookText('name'),
            title: hookText('title'),
            summary: hookText('summary'),
            availability: hookText('availability'),
            jobs: required(jobs, 'jobs in data-cv="experience"'),
            projectGroups: [
                readProjectGroup(hook('client-projects'), site, 'client-projects'),
                readProjectGroup(hook('personal-projects'), site, 'personal-projects')
            ],
            skills: required(skills, 'skill categories in data-cv="skills"'),
            education: {
                degree: hookText('degree'),
                school: hookText('school'),
                graduation: hookText('graduation'),
                start: hookText('start'),
                researchLabel: textOf(researchCard && researchCard.querySelector('h4')) || 'Graduation research',
                research: richText(research, site),
                modules: Array.from(doc.querySelectorAll(FIELDS.modules)).map(textOf).filter(Boolean)
            },
            languages: hookText('languages'),
            interests: hookText('interests'),
            updated: Number.isNaN(updated.getTime()) ? new Date() : updated
        };
    }

    // ==============================================
    // RENDERING THE CV
    // ==============================================

    function el(tag, className, ...children) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        node.append(...children.filter((c) => c != null && c !== ''));
        return node;
    }

    function link(href, label) {
        const a = el('a', null, label || displayUrl(href));
        a.href = href;
        return a;
    }

    function section(title, ...children) {
        return el('section', 'cv-section', el('h2', null, title), ...children);
    }

    function entryHead(tag, title, date) {
        return el('header', 'cv-entry-head', el(tag, 'cv-entry-title', title), date ? el('span', 'cv-entry-date', date) : null);
    }

    function point(label, content) {
        return el('li', null, label ? el('span', 'cv-label', `${label}: `) : null, content);
    }

    function contactLine(items) {
        return el('ul', 'cv-contact', ...items.map((item) => el('li', null, item)));
    }

    // Line 1: the site and the profiles. Line 2: the private details, or the
    // contact form when the CV has no email address (the public CV).
    function renderHeader(d, contact) {
        const web = [link(d.site), ...d.links.map((href) => link(href))];
        const reach = [];
        if (contact && contact.location) reach.push(contact.location);
        if (contact && contact.email) reach.push(link(`mailto:${contact.email}`, contact.email));
        if (contact && contact.phone) reach.push(link(`tel:${contact.phone.replace(/[^\d+]/g, '')}`, contact.phone));
        if (!(contact && contact.email)) reach.push(link(d.contactPage, `${displayUrl(d.contactPage)} (contact form)`));

        return el('header', 'cv-header',
            el('h1', 'cv-name', d.name),
            el('div', 'cv-contact-block', contactLine(web), contactLine(reach)),
            el('p', 'cv-title', d.title)
        );
    }

    function renderJob(job) {
        return el('article', 'cv-entry',
            entryHead('h3', job.title, job.date),
            el('p', 'cv-entry-sub', job.org),
            el('ul', 'cv-points', ...job.points.map((p) => el('li', null, p)))
        );
    }

    function renderProject(project) {
        const sub = [project.client, project.kind].filter(Boolean).join(' · ');
        const subLine = sub || project.link ? el('p', 'cv-entry-sub', sub) : null;
        if (project.link) subLine.append(sub ? ' · ' : '', link(project.link));

        const stages = project.stages.map((stage) => el('div', 'cv-stage',
            el('p', 'cv-stage-title', stage.title),
            el('ul', 'cv-points',
                ...stage.intro.map((p) => el('li', null, p)),
                ...stage.facts.map((f) => point(f.label, f.content))
            )
        ));
        const facts = project.facts.length
            ? el('ul', 'cv-points', ...project.facts.map((f) => point(f.label, f.content)))
            : null;

        return el('article', 'cv-entry cv-project',
            entryHead('h4', project.title, project.date),
            subLine,
            el('p', null, project.description),
            ...stages,
            facts,
            project.tech.length ? el('ul', 'cv-stack', ...project.tech.map((tech) => el('li', null, tech))) : null
        );
    }

    function renderRows(rows) {
        return el('dl', 'cv-rows', ...rows.map(([term, detail]) => el('div', null, el('dt', null, term), el('dd', null, detail))));
    }

    function setPrintFooter(text) {
        // insertRule(), not a <style> element: the page's CSP blocks inline styles.
        try {
            const sheet = document.styleSheets[0];
            sheet.insertRule(`@page { @bottom-left { content: ${JSON.stringify(text)}; } }`, sheet.cssRules.length);
        } catch (err) {
            console.warn('No page footer in print:', err); // The CV itself does not need it.
        }
    }

    function render(d, contact) {
        const e = d.education;
        const month = d.updated.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });

        const education = el('article', 'cv-entry',
            entryHead('h3', e.degree, `${e.start} – ${e.graduation} (expected)`),
            el('p', 'cv-entry-sub', e.school),
            el('ul', 'cv-points',
                point(e.researchLabel, e.research),
                e.modules.length ? point('Modules', e.modules.join(' · ')) : null
            )
        );

        // On screen, the footer closes the sheet. In print, the same text goes
        // into the page margin (see setPrintFooter), so it takes no content space.
        const footerText = `Built from ${displayUrl(d.site)} · Updated ${month}`;
        const footer = el('footer', 'cv-footer', 'Built from ', link(d.site), ` · Updated ${month}`);
        setPrintFooter(footerText);

        return el('div', null,
            renderHeader(d, contact),
            section('Summary', el('p', null, `${d.summary} ${d.availability}`)),
            section('Experience', ...d.jobs.map(renderJob)),
            section('Education', education),
            section('Projects', ...d.projectGroups.map((group) => el('div', 'cv-group',
                el('h3', 'cv-group-title', group.title),
                ...group.projects.map(renderProject)
            ))),
            section('Skills & Languages', renderRows([
                ...d.skills.map((s) => [s.name, s.items.join(', ')]),
                ['Spoken languages', d.languages],
                ['Interests', d.interests]
            ])),
            footer
        );
    }

    // ==============================================
    // BUILD
    // ==============================================

    async function loadPrivateContact() {
        if (!new URLSearchParams(window.location.search).has('private')) return null;
        const response = await fetch(PRIVATE_CONTACT_URL, { cache: 'no-store' });
        if (!response.ok) {
            throw new Error(`cv.html?private=1 needs private/cv-contact.json (HTTP ${response.status}).`);
        }
        const data = await response.json();
        const pick = (key) => (typeof data[key] === 'string' ? data[key].trim() : '');
        return { email: pick('email'), phone: pick('phone'), location: pick('location') };
    }

    async function build() {
        setStatus('loading');
        try {
            const [response, contact] = await Promise.all([
                fetch(SOURCE_URL, { cache: 'no-cache' }),
                loadPrivateContact()
            ]);
            if (!response.ok) throw new Error(`index.html did not load (HTTP ${response.status}).`);

            const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
            const data = extract(doc, response.headers.get('Last-Modified'));

            document.title = `${data.name} — CV`;
            root.replaceChildren(render(data, contact));
            setStatus('ready');
        } catch (error) {
            const hint = window.location.protocol === 'file:'
                ? ' Open this page through a web server, for example: python scripts/build_cv.py --serve'
                : '';
            root.replaceChildren(el('p', 'cv-error', `The CV could not be built: ${error.message}${hint}`));
            document.documentElement.dataset.cvError = error.message;
            setStatus('error');
            console.error(error);
        }
    }

    build();
})();
