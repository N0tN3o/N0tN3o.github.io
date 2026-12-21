import { AxeBuilder } from '@axe-core/playwright';
import { test as base, expect } from '@playwright/test';
import { createServer, respond } from './server.js';

const SITE = 'https://vincenemeth.dev';
const PAGES = ['/', '/contact.html', '/thankyou.html', '/404.html', '/offline.html'];
const THEMES = ['dark', 'light', 'hc-dark', 'hc-light'];

// Stand-ins for the third parties of the contact page. They load the same kinds
// of files from the same hosts, so the page's CSP must allow them.
const THIRD_PARTIES = {
    'https://web3forms.com/client/script.js': {
        contentType: 'text/javascript',
        body: `const s = document.createElement('script'); s.src = 'https://js.hcaptcha.com/1/api.js'; document.body.append(s);`
    },
    'https://js.hcaptcha.com/1/api.js': {
        contentType: 'text/javascript',
        body: `const f = document.createElement('iframe'); f.src = 'https://newassets.hcaptcha.com/widget.html';
               document.querySelector('.h-captcha').append(f); fetch('https://api.hcaptcha.com/check');`
    },
    'https://newassets.hcaptcha.com/widget.html': { contentType: 'text/html', body: '<title>Captcha</title>I am human' },
    'https://api.hcaptcha.com/check': { contentType: 'text/plain', headers: { 'Access-Control-Allow-Origin': '*' }, body: 'ok' }
};

// Every test fails on a script error, a CSP violation or a request to an unknown host.
const test = base.extend({
    problems: async ({}, use) => { // eslint-disable-line no-empty-pattern -- Playwright needs the braces
        const problems = [];
        await use(problems);
        expect(problems).toEqual([]);
    },
    page: async ({ page, problems }, use) => {
        page.on('pageerror', (error) => problems.push(`error: ${error.message}`));
        page.on('console', (message) => {
            if (message.text().startsWith('CSP blocked')) problems.push(message.text());
        });
        await page.addInitScript(() => {
            document.addEventListener('securitypolicyviolation', (event) => {
                console.error(`CSP blocked ${event.blockedURI} (${event.effectiveDirective})`);
            });
        });
        await page.route('**/*', (route) => {
            const url = new URL(route.request().url());
            if (url.origin === SITE) return route.fulfill(respond(url.pathname));
            if (THIRD_PARTIES[url.href]) return route.fulfill(THIRD_PARTIES[url.href]);
            problems.push(`unknown host: ${url.href}`);
            return route.abort();
        });
        await use(page);
    }
});

const theme = (page) => page.locator('html').getAttribute('data-theme');

test('every page loads its own files, and no page has an email or phone link', async ({ page, problems }) => {
    page.on('response', (response) => {
        if (response.status() >= 400) problems.push(`${response.status()} ${response.url()}`);
    });
    for (const path of [...PAGES, '/cv.html']) {
        await page.goto(path, { waitUntil: 'networkidle' });
        await expect(page.locator('h1').first()).toBeVisible();
        await expect(page.locator('a[href^="mailto:"], a[href^="tel:"]')).toHaveCount(0);
    }
});

test('the 404 page has its styles in a subfolder', async ({ page }) => {
    const response = await page.goto('/some/deep/path');
    expect(response.status()).toBe(404);
    await expect(page.locator('.center-page')).toHaveCSS('display', 'grid');
});

test('the CV builds from the home page', async ({ page }) => {
    await page.goto('/cv.html');
    await expect(page.locator('html')).toHaveAttribute('data-cv-status', 'ready');
});

for (const path of PAGES) {
    test(`accessibility of ${path} @chromium`, async ({ page }) => {
        test.slow(); // eight page loads and scans
        for (const id of THEMES) {
            for (const width of [1440, 390]) {
                await page.setViewportSize({ width, height: 900 });
                await page.goto(path);
                await page.evaluate((value) => localStorage.setItem('portfolio-theme', value), id);
                await page.reload();
                await page.evaluate(() => document.querySelectorAll('details').forEach((item) => { item.open = true; }));
                const { violations } = await new AxeBuilder({ page }).exclude('iframe').analyze();
                expect(violations.map((v) => `${id} ${width}px ${v.id}: ${v.nodes[0].target}`)).toEqual([]);
            }
        }
    });
}

test('the theme follows the system until the visitor picks one', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/');
    expect(await theme(page)).toBe('light');
    await page.emulateMedia({ colorScheme: 'dark' });
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

    await page.locator('.sidebar [data-theme-choice="hc-light"]').click();
    await page.goto('/contact.html');
    expect(await theme(page)).toBe('hc-light');
    await expect(page.locator('.sidebar [data-theme-choice="hc-light"]')).toHaveAttribute('aria-pressed', 'true');
});

test('a theme saved by the old site maps to a new one', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => localStorage.setItem('portfolio-theme', 'high-contrast-dark'));
    await page.reload();
    expect(await theme(page)).toBe('hc-dark');
});

test('the mobile menu opens, closes and gives focus back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const button = page.locator('#menuBtn');
    const menu = page.locator('#mobileMenu');

    await button.click();
    await expect(menu).toBeVisible();
    await expect(button).toHaveAttribute('aria-expanded', 'true');
    await page.keyboard.press('Escape');
    await expect(menu).toBeHidden();
    await expect(button).toBeFocused();

    await button.click();
    await menu.locator('a[href="#skills"]').click();
    await expect(menu).toBeHidden();
    await expect(page.locator('#skills')).toBeInViewport();
});

test('the year tabs work from the keyboard', async ({ page }) => {
    await page.goto('/');
    await page.locator('#tab-year-2').focus();
    for (const [key, year] of [['ArrowRight', 3], ['ArrowRight', 1], ['End', 3], ['Home', 1]]) {
        await page.keyboard.press(key);
        await expect(page.locator(`#tab-year-${year}`)).toBeFocused();
        await expect(page.locator('.year:visible')).toHaveId(`year-${year}`);
    }
});

for (const height of [700, 1000, 1500]) {
    test(`the navigation marks the section in view, ${height}px high`, async ({ page }) => {
        await page.setViewportSize({ width: 1440, height });
        await page.goto('/');
        const current = page.locator('.side-nav [aria-current]');
        await expect(current).toHaveAttribute('href', '#about');
        for (const id of ['projects', 'skills', 'education', 'contact', 'about']) {
            await page.locator(`.side-nav a[href="#${id}"]`).click();
            await expect(current).toHaveAttribute('href', `#${id}`);
        }
        await page.goto('/');
        await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
        await expect(current).toHaveAttribute('href', '#contact');
    });
}

test('the contact form loads the captcha and posts to Web3Forms', async ({ page }) => {
    let post;
    await page.route('https://api.web3forms.com/submit', (route) => {
        post = new URLSearchParams(route.request().postData());
        return route.fulfill({ contentType: 'text/html', body: '<h1>Received</h1>' });
    });
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/contact.html');
    await expect(page.locator('.h-captcha')).toHaveAttribute('data-theme', 'light');
    await expect(page.frameLocator('.h-captcha iframe').getByText('I am human')).toBeVisible();

    await page.getByLabel('Name').fill('Test');
    await page.getByLabel('Email').fill('test@example.com');
    await page.getByLabel('Subject').selectOption('job');
    await page.getByLabel('Message').fill('Hello');
    await page.getByRole('button', { name: 'Send message' }).click();
    await expect(page.getByRole('heading', { name: 'Received' })).toBeVisible();
    expect(post.get('subject')).toBe('Portfolio Inquiry: Job Opportunity');
    expect(post.get('redirect')).toBe(`${SITE}/thankyou.html`);
    expect(post.has('botcheck')).toBe(false);
});

test.describe('without JavaScript', () => {
    test.use({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });

    test('the section links and all study years show', async ({ page }) => {
        await page.goto('/');
        await expect(page.locator('.side-nav')).toBeVisible();
        await expect(page.locator('.year:visible')).toHaveCount(3);
        await expect(page.locator('#menuBtn')).toBeHidden();
    });
});

// This test uses a real server, because a service worker makes its own requests.
base.describe('offline', () => {
    base.use({ serviceWorkers: 'allow' });

    base('saved pages open, and others show the offline page @chromium', async ({ page }) => {
        const server = createServer();
        const listen = (port) => new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
        const stop = () => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); });
        await listen(0);
        const { port } = server.address();
        const local = `http://127.0.0.1:${port}`;
        await page.goto(local);
        await page.evaluate(() => navigator.serviceWorker.ready);

        await stop();
        await page.goto(`${local}/contact.html`);
        await expect(page.locator('#contactForm')).toBeVisible();
        await page.goto(`${local}/not/saved`);
        await expect(page.locator('h1')).toHaveText("You're offline");
        await expect(page.locator('.center-page')).toHaveCSS('display', 'grid');

        await listen(port);
        await page.getByRole('link', { name: 'Try again' }).click();
        await expect(page.locator('h1')).toHaveText('Page not found');
        expect(page.url()).toBe(`${local}/not/saved`);
        await stop();
    });
});
