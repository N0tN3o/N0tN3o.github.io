import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
    testDir: 'tests',
    fullyParallel: true,
    forbidOnly: Boolean(process.env.CI),
    reporter: process.env.CI ? [['github'], ['list']] : 'list',
    use: {
        // The tests answer requests to this origin with the local files (see tests/site.spec.js).
        baseURL: 'https://vincenemeth.dev',
        contextOptions: { reducedMotion: 'reduce' },
        serviceWorkers: 'block'
    },
    projects: [
        { name: 'chromium', use: devices['Desktop Chrome'] },
        { name: 'firefox', use: devices['Desktop Firefox'], grepInvert: /@chromium/ },
        { name: 'webkit', use: devices['Desktop Safari'], grepInvert: /@chromium/ }
    ]
});
