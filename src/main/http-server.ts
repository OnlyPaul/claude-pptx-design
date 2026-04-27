// src/main/http-server.ts
//
// Localhost-only HTTP file server + WebSocket live-reload endpoint
// (D-37..D-40, VIEWER-01).
//
// One http.Server hosts:
//   - express.static under outputRoot = <repoRoot>/output/
//   - WebSocketServer({ noServer: true }) at /__live (manual upgrade filter)
//
// Bind: 127.0.0.1:0 (OS-assigned port). Port read back from server.address()
// in the listen() callback. Plan 07 wires the port into IPC server:ready
// for the renderer; Plan 06 wires file-watcher events into broadcast().

import * as http from 'node:http';
import path from 'node:path';
import express, { type NextFunction, type Request, type Response } from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { logLine } from './log-sink.js';

/** D-39 - Content-Security-Policy header literal. */
const CSP =
  "default-src 'self' 'unsafe-inline' 'unsafe-eval'; " +
  "font-src 'self' https://fonts.gstatic.com https://fonts.googleapis.com https://api.fontshare.com data:; " +
  "img-src 'self' data: blob:; " +
  "connect-src 'self' ws://127.0.0.1:*";

/** D-40 - only WS upgrades to this path are accepted. */
const WS_PATH = '/__live';

/** Heartbeat interval - drop dead WS clients after one missed pong. */
const WS_PING_INTERVAL_MS = 30_000;

export interface HttpServerHandle {
  /** OS-assigned port from `server.address()`. */
  port: number;
  /**
   * Broadcast to every connected /__live client.
   * Plan 06 calls this with `{ type: 'reload', slug, path, ts }`.
   */
  broadcast: (msg: unknown) => void;
  /** Graceful close - closes WS first, then the underlying http.Server. */
  close: () => Promise<void>;
}

/**
 * Build (but do not yet listen on) an HTTP server. Call `.listen()` to
 * actually bind to 127.0.0.1:0; the returned promise resolves with the
 * handle.
 */
export function createHttpServer(opts: { repoRoot: string }): {
  listen: () => Promise<HttpServerHandle>;
} {
  const outputRoot = path.join(opts.repoRoot, 'output');
  const app = express();

  // ---- D-38 path-traversal guard (BEFORE express.static) ----
  app.use((req: Request, res: Response, next: NextFunction) => {
    // RESEARCH Pitfall #4: anchor under outputRoot via leading '.'.
    const requested = path.resolve(outputRoot, `.${req.path}`);
    if (requested !== outputRoot && !requested.startsWith(outputRoot + path.sep)) {
      void logLine('WARN', '[server]', `403 traversal-rejected req.path=${req.path}`);
      res.status(403).type('text/plain').send('forbidden');
      return;
    }
    next();
  });

  // ---- D-38 + D-39 static handler ----
  app.use(
    express.static(outputRoot, {
      dotfiles: 'deny',
      etag: true,
      maxAge: 0,
      cacheControl: true,
      acceptRanges: true,
      setHeaders(res, filePath) {
        res.setHeader('Content-Security-Policy', CSP);
        if (filePath.endsWith('.js')) {
          res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
        }
        if (filePath.endsWith('.wasm')) {
          res.setHeader('Content-Type', 'application/wasm');
        }
      },
    }),
  );

  // ---- 404 fallthrough (after static) ----
  app.use((_req: Request, res: Response) => {
    res.status(404).type('text/plain').send('not found');
  });

  const server = http.createServer(app);

  // ---- D-40 WS attach (noServer + manual upgrade filter) ----
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1');
    if (url.pathname !== WS_PATH) {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }
    wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
  });

  // ---- Heartbeat - drop zombie WS clients ----
  wss.on('connection', (ws: WebSocket) => {
    let alive = true;
    ws.on('pong', () => {
      alive = true;
    });
    const ping = setInterval(() => {
      if (!alive) {
        ws.terminate();
        return;
      }
      alive = false;
      try {
        ws.ping();
      } catch {
        /* ignore - connection torn down */
      }
    }, WS_PING_INTERVAL_MS);
    ws.on('close', () => clearInterval(ping));
  });

  // ---- listen() returns the handle ----
  return {
    listen(): Promise<HttpServerHandle> {
      return new Promise((resolve, reject) => {
        const onError = (err: Error): void => {
          server.removeListener('error', onError);
          reject(err);
        };
        server.once('error', onError);
        server.listen(0, '127.0.0.1', () => {
          server.removeListener('error', onError);
          const addr = server.address();
          if (!addr || typeof addr === 'string') {
            reject(new Error('http-server: listen returned no port'));
            return;
          }
          void logLine('INFO', '[server]', `listening on 127.0.0.1:${addr.port} root=${outputRoot}`);
          resolve({
            port: addr.port,
            broadcast(msg: unknown) {
              const data = typeof msg === 'string' ? msg : JSON.stringify(msg);
              for (const client of wss.clients) {
                if (client.readyState === 1 /* OPEN */) {
                  try {
                    client.send(data);
                  } catch {
                    /* ignore - best effort fanout */
                  }
                }
              }
            },
            close() {
              return new Promise<void>((res) => {
                wss.close(() => {
                  server.close(() => res());
                });
              });
            },
          });
        });
      });
    },
  };
}
