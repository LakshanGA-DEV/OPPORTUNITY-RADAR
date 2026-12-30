import { NextResponse, type NextRequest } from 'next/server';

/** Adds a Content-Security-Policy with a fresh nonce to every page. */
export function proxy(request: NextRequest) {
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const dev = process.env.NODE_ENV === 'development';
  // The landing page is a plain file, so its script cannot carry a nonce. It may only load files of this site.
  const scripts = request.nextUrl.pathname === '/landing.html' ? "script-src 'self'" : `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${dev ? " 'unsafe-eval'" : ''}`;
  const policy = [
    "default-src 'self'", scripts,
    // React writes a few inline style attributes (positions on the radar). Styles cannot run code.
    "style-src 'self' 'unsafe-inline'", "img-src 'self' data:", "font-src 'self'", `connect-src 'self'${dev ? ' ws:' : ''}`, "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'",
  ].join('; ');
  const headers = new Headers(request.headers);
  headers.set('x-nonce', nonce);
  headers.set('content-security-policy', policy);
  const response = NextResponse.next({ request: { headers } });
  response.headers.set('content-security-policy', policy);
  return response;
}

export const config = { matcher: ['/((?!api|_next/static|_next/image|favicon.ico|icon.svg).*)'] };
