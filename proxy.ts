import { NextRequest, NextResponse } from 'next/server';
import { getAccessContext } from './lib/auth';
import { canOpenDashboard, firstB2CRoute } from './lib/accessPolicy';

export async function proxy(request: NextRequest) {
  const token = request.cookies.get('admin_token')?.value;
  if (!token) return NextResponse.redirect(new URL('/login', request.url));
  try {
    const context = await getAccessContext(token);
    if (!context?.access.active) return NextResponse.redirect(new URL('/login?error=unauthorized', request.url));
    if (context.user.mustChangePassword) return NextResponse.redirect(new URL('/change-password', request.url));
    const pathname = request.nextUrl.pathname;
    if (pathname === '/portal' || canOpenDashboard(context.access, pathname)) return NextResponse.next();
    const target = pathname === '/dashboard' && context.access.b2c ? firstB2CRoute(context.access) : '/portal';
    return NextResponse.redirect(new URL(target, request.url));
  } catch {
    return new NextResponse('Unable to verify portal access. Please try again.', { status: 503 });
  }
}

export const config = { matcher: ['/dashboard/:path*', '/portal'] };
