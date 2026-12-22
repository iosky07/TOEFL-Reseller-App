import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { Card } from "@/components/ui";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PasswordForm, ProfileForm } from "./forms";

export const metadata: Metadata = { title: "Profil & toko" };

const SHOP_DOMAIN = process.env.NEXT_PUBLIC_SHOP_DOMAIN ?? "domainname.com";

export default async function ProfilePage() {
  const user = await requireRole("reseller");
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("display_name, whatsapp, shop_slug, brand_color").eq("id", user.id).single();

  return (
    <>
      <PageHeader eyebrow={user.email} title="Profil & toko" />
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Card title="Toko kamu">
          <ProfileForm
            displayName={profile?.display_name ?? ""}
            whatsapp={profile?.whatsapp ? profile.whatsapp.replace(/^62/, "0") : ""}
            shopSlug={profile?.shop_slug ?? ""}
            brandColor={profile?.brand_color ?? "#0E6F5C"}
            shopDomain={SHOP_DOMAIN}
          />
        </Card>
        <Card title="Keamanan akun">
          <PasswordForm />
        </Card>
      </div>
    </>
  );
}
