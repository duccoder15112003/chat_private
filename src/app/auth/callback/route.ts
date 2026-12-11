// SPDX-License-Identifier: MIT
import { NextResponse } from "next/server";
import { sanitizeNextPath } from "@/lib/security/redirect";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const safeNext = sanitizeNextPath(requestUrl.searchParams.get("next"), "/chat");

  if (!code) {
    return NextResponse.redirect(
      new URL("/login?error=auth_callback_failed", requestUrl),
    );
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);

  if (error) {
    return NextResponse.redirect(
      new URL("/login?error=auth_callback_failed", requestUrl),
    );
  }

  return NextResponse.redirect(new URL(safeNext, requestUrl));
}
