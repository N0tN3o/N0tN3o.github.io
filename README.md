# vincenemeth.dev

[![CI](https://github.com/N0tN3o/N0tN3o.github.io/actions/workflows/ci.yml/badge.svg)](https://github.com/N0tN3o/N0tN3o.github.io/actions/workflows/ci.yml)

My portfolio site: [vincenemeth.dev](https://vincenemeth.dev). It is plain HTML, CSS and JavaScript, with no framework and no build step.

<picture>
  <source media="(prefers-color-scheme: light)" srcset=".github/screenshot-light.png">
  <img src=".github/screenshot-dark.png" alt="The home page: a sidebar with my name, role and navigation, next to the project cards." width="800">
</picture>

## Features

- Four themes: dark, light, and a high-contrast version of each. The site follows the system setting until the visitor picks a theme.
- Accessible: keyboard control, WCAG 2.2 AA contrast, and all content available without JavaScript.
- A CV that builds itself from the content of the home page.
- A strict Content Security Policy.
- Offline support with a service worker.

## Run it locally

With Node.js 22 or later:

```sh
npm start
```

Then open <http://127.0.0.1:8000>. You do not need to install packages for this. `python -m http.server` also works, but it does not show the 404 page.

## Structure

| Path | Content |
| --- | --- |
| `index.html`, `contact.html`, `thankyou.html` | The pages |
| `404.html`, `offline.html` | The error pages |
| `cv.html`, `src/js/cv.js`, `src/css/cv.css` | The CV, built from `index.html` in the browser |
| `src/css/site.css` | The styles for all other pages, with the theme colours at the top |
| `src/js/theme.js` | Applies the theme before the first paint |
| `src/js/shared.js` | The mobile menu, the footer year and the service worker registration |
| `src/js/script.js`, `src/js/contact.js` | The scripts for the home page and the contact page |
| `sw.js` | The service worker |
| `scripts/` | Python scripts that build the CV PDF and the images |
| `tests/` | The browser tests and the local server |

## Change the site

- **Content:** edit `index.html`, then run `python scripts/build_cv.py` to update the CV PDF. CI fails if the PDF and the site do not match. The CV must fit on two pages. Build it on Windows, because the layout uses the Segoe UI font.
- **Icons and link preview:** edit the SVG files in `images/`, then run `python scripts/build_images.py`. It needs Pillow (`pip install pillow`).
- **New file from another host, or an inline script or style:** the Content Security Policy blocks it. Change the policy in the `<head>` of the page first.
- **New, renamed or deleted file:** update the list in `sw.js` if the page must work offline, and increase `CACHE_VERSION`.

## Test it

```sh
npm install
npx playwright install chromium firefox webkit
npm run lint
npm test
```

The tests open the site in three browser engines. They cover the themes, menu, tabs, navigation, contact form, offline page, security policy and accessibility. They do not send messages. To check the CV PDF, run `python scripts/build_cv.py --check`. It needs pypdfium2 (`pip install pypdfium2`).

CI runs all of these checks, a link check and Lighthouse on every pull request.

## Deployment

GitHub Pages publishes the `main` branch after each push.

## Licence

The code is under the [MIT licence](LICENSE). The text, the CV, the name, the logo and the preview images are not: all rights reserved.
