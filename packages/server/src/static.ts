import { createReadStream, existsSync, statSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { extname, join, normalize } from 'node:path';

const CONTENT_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.json': 'application/json; charset=utf-8',
  '.ico': 'image/x-icon',
};

const isFile = (p: string): boolean => existsSync(p) && statSync(p).isFile();

/**
 * Minimal static server for the built web app. index.html is the SPA fallback
 * for extensionless routes; asset requests that miss are 404. If the build
 * directory does not exist yet, every request is a friendly 503.
 */
export function createStaticHandler(
  rootDir: string,
): (req: IncomingMessage, res: ServerResponse) => void {
  return (req, res) => {
    if (!existsSync(rootDir)) {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('the parlour is still being built');
      return;
    }

    const pathname = (req.url ?? '/').split('?')[0] ?? '/';
    const decoded = safeDecode(pathname);
    // Strip any leading traversal, then confine to the root.
    const rel = normalize(decoded).replace(/^(\.\.[/\\])+/, '');
    const filePath = join(rootDir, rel);
    if (filePath !== rootDir && !filePath.startsWith(rootDir + '/') && !filePath.startsWith(rootDir + '\\')) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('forbidden');
      return;
    }

    if (isFile(filePath)) {
      serveFile(res, filePath, extname(filePath));
      return;
    }

    // SPA fallback: extensionless routes render index.html.
    if (extname(filePath) === '') {
      const index = join(rootDir, 'index.html');
      if (isFile(index)) {
        serveFile(res, index, '.html');
        return;
      }
    }

    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end('not found');
  };
}

function safeDecode(pathname: string): string {
  try {
    return decodeURIComponent(pathname);
  } catch {
    return pathname;
  }
}

function serveFile(res: ServerResponse, filePath: string, ext: string): void {
  const contentType = CONTENT_TYPES[ext.toLowerCase()] ?? 'application/octet-stream';
  res.writeHead(200, { 'content-type': contentType });
  createReadStream(filePath)
    .on('error', () => {
      if (!res.headersSent) res.writeHead(500);
      res.end();
    })
    .pipe(res);
}
