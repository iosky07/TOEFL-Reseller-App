import { AppShell } from "@/components/app-shell";
import { CheckIcon, TagIcon, UsersIcon, WalletIcon } from "@/components/icons";
import { requireRole } from "@/lib/auth";

const nav = [
  { href: "/owner", label: "Pembayaran", icon: <WalletIcon />, exact: true },
  { href: "/owner/hasil", label: "Hasil ujian", icon: <CheckIcon /> },
  { href: "/owner/layanan", label: "Layanan & harga", icon: <TagIcon /> },
  { href: "/owner/reseller", label: "Reseller", icon: <UsersIcon /> },
];

export default async function OwnerLayout({ children }: LayoutProps<"/owner">) {
  const user = await requireRole("owner");

  return (
    <AppShell name={user.display_name || user.email} roleLabel="Owner" nav={nav}>
      {children}
    </AppShell>
  );
}
