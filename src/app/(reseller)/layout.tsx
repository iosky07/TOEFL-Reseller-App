import { AppShell } from "@/components/app-shell";
import { CopyButton } from "@/components/copy-button";
import { ChartIcon, HomeIcon, PlusIcon, UserIcon, UsersIcon } from "@/components/icons";
import { requireRole } from "@/lib/auth";

const nav = [
  { href: "/", label: "Beranda", icon: <HomeIcon />, exact: true },
  { href: "/booking", label: "Booking baru", icon: <PlusIcon /> },
  { href: "/client", label: "Client", icon: <UsersIcon /> },
  { href: "/laporan", label: "Laporan", icon: <ChartIcon /> },
  { href: "/profil", label: "Profil & toko", icon: <UserIcon /> },
];

const SHOP_DOMAIN = process.env.NEXT_PUBLIC_SHOP_DOMAIN ?? "domainname.com";

export default async function ResellerLayout({ children }: LayoutProps<"/">) {
  const user = await requireRole("reseller");
  const shop = user.shop_slug ? `${user.shop_slug}.${SHOP_DOMAIN}` : null;

  return (
    <AppShell
      name={user.display_name || user.email}
      roleLabel="Reseller"
      nav={nav}
      footer={
        shop && (
          <div className="flex flex-col gap-1 rounded-xl border border-line bg-surface p-3.5">
            <span className="text-xs text-muted">Link toko kamu</span>
            <span className="truncate text-[13px] font-semibold">{shop}</span>
            <CopyButton text={`https://${shop}`} className="self-start text-xs font-semibold text-brand-strong hover:underline" />
          </div>
        )
      }
    >
      {children}
    </AppShell>
  );
}
