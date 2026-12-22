import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Pembayaran & hasil" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Area owner" title="Pembayaran & hasil" />
      <ComingSoon items={["Pembayaran masuk lewat QRIS, lunas otomatis", "Ringkasan pemasukan bulan ini"]} />
    </>
  );
}
