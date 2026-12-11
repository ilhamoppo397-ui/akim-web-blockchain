import { defineMiddleware } from 'astro:middleware';
import { SESSION_COOKIE, json, open } from './lib/auth';

// Halaman dan API yang hanya boleh dibuka admin
function needsAdmin(pathname: string, routePattern: string): boolean {
  let path = pathname;
  try { path = decodeURIComponent(pathname); } catch {}
  path = path.toLowerCase().replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1');

  if (path === '/admin/login') return false;
  return [path, routePattern.toLowerCase()].some(
    (p) => p === '/admin' || p.startsWith('/admin/') || p === '/api/certificates'
  );
}

export const onRequest = defineMiddleware(async (context, next) => {
  let response: Response | null = null;

  // Domain ini khusus sertifikat: halaman depan langsung ke cek sertifikat
  if (context.url.pathname === '/') response = context.redirect('/certificate');

  if (needsAdmin(context.url.pathname, context.routePattern || '')) {
    if (!open('session', context.cookies.get(SESSION_COOKIE)?.value)) {
      response = context.url.pathname.startsWith('/api/')
        ? json({ ok: false, error: 'Silakan login sebagai admin.' }, 401)
        : context.redirect('/admin/login');
    }
  }

  response ??= await next();

  // Security Headers
  response.headers.set('X-Frame-Options', 'DENY');
  response.headers.set('X-Content-Type-Options', 'nosniff');
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  response.headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  response.headers.set('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');

  // CORS whitelist
  const origin = context.request.headers.get('origin');
  const allowedOrigins = [
    'https://akim.web.id',
    'https://certificate.akim.web.id',
  ];

  if (origin && allowedOrigins.includes(origin)) {
    response.headers.set('Access-Control-Allow-Origin', origin);
    response.headers.set('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    response.headers.set('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  } else {
    response.headers.delete('Access-Control-Allow-Origin');
  }

  return response;
});
