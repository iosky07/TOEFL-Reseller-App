import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Layanan & harga" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Area owner" title="Layanan & harga" />
      <ComingSoon items={["Kategori, layanan, paket dan harga", "Jadwal dan kuota per sesi", "Kode promo"]} />
    </>
  );
}
