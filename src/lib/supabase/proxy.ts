// SPDX-License-Identifier: MIT
import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { env } from "@/lib/env";
import { sanitizeNextPath } from "@/lib/security/redirect";
import type { Database } from "@/types/database";

const PROTECTED_PREFIXES = ["/chat", "/contacts", "/join"] as const;
const AUTH_PREFIXES = ["/login", "/register", "/forgot-password"] as const;
const PASSTHROUGH_PREFIXES = ["/auth/callback", "/reset-password", "/api"] as const;

function matchesRoutePrefix(pathname: string, prefix: string): boolean {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function copyCookiesAndCacheHeaders(from: NextResponse, to: NextResponse): NextResponse {
  from.cookies.getAll().forEach((cookie) => {
    to.cookies.set(cookie);
  });

  const cacheHeaders = ["cache-control", "expires", "pragma"] as const;
  cacheHeaders.forEach((header) => {
    const value = from.headers.get(header);
    if (value) {
      to.headers.set(header, value);
    }
  });

  return to;
}

export async function updateSession(request: NextRequest): Promise<NextResponse> {
  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });

          response = NextResponse.next({ request });

          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });

          Object.entries(headers).forEach(([key, value]) => {
            response.headers.set(key, value);
          });
        },
      },
    },
  );

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  const isAuthenticated = !claimsError && Boolean(claimsData?.claims?.sub);

  const { pathname, search } = request.nextUrl;

  if (PASSTHROUGH_PREFIXES.some((prefix) => matchesRoutePrefix(pathname, prefix))) {
    return response;
  }

  const isProtectedRoute = PROTECTED_PREFIXES.some((prefix) =>
    matchesRoutePrefix(pathname, prefix),
  );
  if (!isAuthenticated && isProtectedRoute) {
    const safeNext = sanitizeNextPath(`${pathname}${search}`, "/chat");
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", safeNext);
    return copyCookiesAndCacheHeaders(response, NextResponse.redirect(loginUrl));
  }

  const isAuthRoute = AUTH_PREFIXES.some((prefix) =>
    matchesRoutePrefix(pathname, prefix),
  );
  if (isAuthenticated && isAuthRoute) {
    const chatUrl = new URL("/chat", request.url);
    return copyCookiesAndCacheHeaders(response, NextResponse.redirect(chatUrl));
  }

  return response;
}
