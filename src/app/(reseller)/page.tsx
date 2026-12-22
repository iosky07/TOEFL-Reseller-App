import Link from "next/link";
import { ComingSoon, PageHeader } from "@/components/app-shell";
import { requireRole } from "@/lib/auth";

export default async function HomePage() {
  const user = await requireRole("reseller");
  const today = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", timeZone: "Asia/Jakarta" }).format(new Date());

  return (
    <>
      <PageHeader
        eyebrow={today}
        title={`Halo, ${user.display_name || "Reseller"}`}
        actions={
          <Link href="/booking" className="flex h-11 items-center rounded-xl bg-brand px-5 text-sm font-bold text-on-brand">
            + Booking baru
          </Link>
        }
      />
      <ComingSoon
        items={[
          "Ringkasan: ujian minggu ini, belum lunas, menunggu hasil, berhasil bulan ini",
          "Perlu tindakan: tagihan belum dibayar, QRIS kedaluwarsa, draft booking",
          "Jadwal ujian terdekat",
        ]}
      />
    </>
  );
}
