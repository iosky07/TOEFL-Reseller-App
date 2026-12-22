import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { AppRole, Profile } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export type CurrentUser = Pick<Profile, "id" | "role" | "display_name" | "shop_slug" | "brand_color"> & {
  email: string;
};

/** Returns the signed-in, active user, or sends them to /login. Cached per request. */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const claims = claimsData?.claims;
  if (!claims?.sub) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("id, role, display_name, shop_slug, brand_color, is_active")
    .eq("id", claims.sub)
    .single();

  if (!profile || !profile.is_active) redirect("/login?error=inactive");

  return {
    id: profile.id,
    role: profile.role,
    display_name: profile.display_name,
    shop_slug: profile.shop_slug,
    brand_color: profile.brand_color,
    email: typeof claims.email === "string" ? claims.email : "",
  };
});

/** Like requireUser, but also sends the user to their own home if the role does not match. */
export async function requireRole(role: AppRole): Promise<CurrentUser> {
  const user = await requireUser();
  if (user.role !== role) redirect(homeFor(user.role));
  return user;
}

export function homeFor(role: AppRole) {
  return role === "owner" ? "/owner" : "/";
}
