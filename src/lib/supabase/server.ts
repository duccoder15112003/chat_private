// SPDX-License-Identifier: MIT
import { createServerClient } from "@supabase/ssr";
import type { User } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { env } from "@/lib/env";
import { UnauthorizedError } from "@/lib/security/errors";
import type { Database } from "@/types/database";

export { UnauthorizedError };

export async function createServerSupabaseClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // Read-only cookie store in Server Components; proxy.ts handles cookie refresh.
          }
        },
      },
    },
  );
}

export async function requireAuthenticatedUser(): Promise<{
  supabase: Awaited<ReturnType<typeof createServerSupabaseClient>>;
  user: User;
}> {
  const supabase = await createServerSupabaseClient();

  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser();

  if (userError || !user) {
    throw new UnauthorizedError();
  }

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (claimsError) {
    throw new UnauthorizedError();
  }

  if (claimsData?.claims?.sub && claimsData.claims.sub !== user.id) {
    throw new UnauthorizedError();
  }

  return { supabase, user };
}
