// Minimal static server for local use: npm start
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const TYPES = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8'
};

export const server = createServer(async (request, response) => {
    try {
        const path = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
        const file = resolve(ROOT, `.${path === '/' ? '/index.html' : path}`);
        if (!file.startsWith(ROOT + sep)) throw new Error('Outside the project');
        const body = await readFile(file);
        response.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream' });
        response.end(body);
    } catch {
        response.writeHead(404).end('Not found');
    }
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const port = Number(process.env.PORT) || 3000;
    server.listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
}
