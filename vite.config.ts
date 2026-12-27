import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import type { IncomingMessage, ServerResponse } from 'http';
import { defineConfig, type Plugin } from 'vite';

const MIME_TYPES: Record<string, string> = {
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
};

function createMultiPublicMiddleware(publicDirs: string[]) {
  return (
    req: IncomingMessage,
    res: ServerResponse,
    next: (err?: unknown) => void
  ) => {
    if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
      next();
      return;
    }
    const cleanUrl = decodeURIComponent(req.url.split('?')[0] || '/');
    const relPath = cleanUrl.replace(/^\/+/, '');
    if (!relPath || relPath.includes('..')) {
      next();
      return;
    }

    for (const dir of publicDirs) {
      const candidate = path.resolve(dir, relPath);
      if (!candidate.startsWith(dir + path.sep)) continue;
      if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
        const ext = path.extname(candidate).toLowerCase();
        const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
        res.setHeader('Content-Type', mime);
        if (req.method === 'HEAD') {
          res.statusCode = 200;
          res.end();
          return;
        }
        fs.createReadStream(candidate).pipe(res);
        return;
      }
    }

    next();
  };
}

function multiSubjectPublicPlugin(): Plugin {
  const publicDirs = [
    path.resolve(__dirname, 'mathematics/public'),
    path.resolve(__dirname, 'physics/public'),
  ];

  return {
    name: 'nmt-hub-multi-public',
    configureServer(server) {
      server.middlewares.use(createMultiPublicMiddleware(publicDirs));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createMultiPublicMiddleware(publicDirs));
    },
    closeBundle(error?: Error) {
      if (error) return;
      const distDir = path.resolve(__dirname, 'dist');
      if (!fs.existsSync(distDir)) return;
      for (const dir of publicDirs) {
        if (fs.existsSync(dir)) {
          fs.cpSync(dir, distDir, { recursive: true, force: true });
        }
      }
    },
  };
}

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss(), multiSubjectPublicPlugin()],
    optimizeDeps: {
      include: ['react', 'react-dom', 'react-dom/client', 'lucide-react', 'katex'],
    },
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
      allowedHosts: true,
    },
  };
});
