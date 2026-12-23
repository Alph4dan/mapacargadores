#!/usr/bin/env node
/**
 * CargaMapa · Servidor estático + Proxy CORS ligero (Node.js puro, sin dependencias)
 *
 * Resuelve el bloqueo CORS del navegador para consultar:
 *   - Feeds oficiales REVE / NAP / AFIR (nap.transportes.gob.es, mapareve.es, datos.gob.es)
 *   - TomTom EV Charging Stations Availability API (api.tomtom.com)
 *
 * Uso:
 *   node server/proxy.mjs
 *   Abrir http://localhost:8080
 */

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8080);

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.geojson': 'application/geo+json; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon'
};

// Caché en memoria (5 min para feeds estáticos REVE/NAP, 60s para endpoints dinámicos/TomTom)
const responseCache = new Map();

function isAllowedTarget(urlObj) {
  if (!['http:', 'https:'].includes(urlObj.protocol)) return false;
  const host = urlObj.hostname.toLowerCase();
  // Bloquear direcciones locales/privadas (protección SSRF básica)
  if (host === 'localhost' || host === '127.0.0.1' || host === '::1' || host.startsWith('192.168.') || host.startsWith('10.')) {
    return false;
  }
  return true;
}

async function handleProxyRequest(req, res, requestUrl) {
  const targetParam = requestUrl.searchParams.get('url');
  if (!targetParam) {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Falta parámetro ?url=' }));
    return;
  }

  let targetUrl;
  try {
    targetUrl = new URL(targetParam);
  } catch {
    res.writeHead(400, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'URL de destino no válida' }));
    return;
  }

  if (!isAllowedTarget(targetUrl)) {
    res.writeHead(403, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Destino no permitido por el proxy local' }));
    return;
  }

  const isDynamic = targetUrl.hostname.includes('tomtom.com') || /status|dynamic|availability|ocpi/i.test(targetUrl.pathname);
  const ttlMs = isDynamic ? 60 * 1000 : 5 * 60 * 1000;
  const cacheKey = targetUrl.toString();

  const cached = responseCache.get(cacheKey);
  if (cached && Date.now() - cached.ts < ttlMs) {
    res.writeHead(200, {
      'Content-Type': cached.contentType,
      'Access-Control-Allow-Origin': '*',
      'X-Proxy-Cache': 'HIT'
    });
    res.end(cached.body);
    return;
  }

  try {
    const forwardHeaders = {
      'User-Agent': 'CargaMapa-Proxy/1.0',
      'Accept': 'application/json, application/xml, text/xml, */*'
    };
    if (req.headers['authorization']) forwardHeaders['Authorization'] = req.headers['authorization'];
    if (req.headers['x-api-key']) forwardHeaders['X-API-Key'] = req.headers['x-api-key'];

    const upstream = await fetch(targetUrl, {
      method: 'GET',
      headers: forwardHeaders,
      signal: AbortSignal.timeout(15000)
    });

    const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
    const body = Buffer.from(await upstream.arrayBuffer());

    if (upstream.ok) {
      responseCache.set(cacheKey, { ts: Date.now(), contentType, body });
    }

    res.writeHead(upstream.status, {
      'Content-Type': contentType,
      'Access-Control-Allow-Origin': '*',
      'X-Proxy-Cache': 'MISS'
    });
    res.end(body);
  } catch (err) {
    res.writeHead(502, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    });
    res.end(JSON.stringify({ error: `Error upstream: ${err.message}` }));
  }
}

async function handleStaticFile(res, pathname) {
  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.resolve(ROOT_DIR, '.' + safePath);
  if (!resolved.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  try {
    const data = await fs.readFile(resolved);
    const ext = path.extname(resolved).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('404 · Archivo no encontrado');
  }
}

const server = http.createServer(async (req, res) => {
  const reqUrl = new URL(req.url, `http://localhost:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Authorization, X-API-Key, Content-Type'
    });
    res.end();
    return;
  }

  if (reqUrl.pathname === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'cargamapa-cors-proxy' }));
    return;
  }

  if (reqUrl.pathname === '/api/proxy') {
    await handleProxyRequest(req, res, reqUrl);
    return;
  }

  await handleStaticFile(res, reqUrl.pathname);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`CargaMapa activo en http://localhost:${PORT}`);
  console.log(`Proxy CORS oficial (REVE / NAP / AFIR / TomTom) listo en http://localhost:${PORT}/api/proxy`);
});
