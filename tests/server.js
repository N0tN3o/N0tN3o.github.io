// Serves the site like GitHub Pages: 404.html, with status 404, for a missing path.
// `npm start` runs it for local work. The tests use respond() directly.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(import.meta.dirname, '..');
const TYPES = {
    '.css': 'text/css; charset=utf-8',
    '.html': 'text/html; charset=utf-8',
    '.ico': 'image/x-icon',
    '.js': 'text/javascript; charset=utf-8',
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.svg': 'image/svg+xml',
    '.txt': 'text/plain; charset=utf-8',
    '.webmanifest': 'application/manifest+json',
    '.xml': 'application/xml'
};

export function respond(pathname) {
    let file = path.join(ROOT, decodeURIComponent(pathname));
    if (pathname.endsWith('/')) file = path.join(file, 'index.html');
    const found = file.startsWith(ROOT + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
    if (!found) file = path.join(ROOT, '404.html');
    return {
        status: found ? 200 : 404,
        contentType: TYPES[path.extname(file)] ?? 'application/octet-stream',
        body: fs.readFileSync(file)
    };
}

export function createServer() {
    return http.createServer((request, response) => {
        const { status, contentType, body } = respond(new URL(request.url, 'http://localhost').pathname);
        response.writeHead(status, { 'Content-Type': contentType, 'Cache-Control': 'no-store' });
        response.end(body);
    });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = Number(process.env.PORT) || 8000;
    createServer().listen(port, '127.0.0.1', () => console.log(`http://127.0.0.1:${port}/`));
}
