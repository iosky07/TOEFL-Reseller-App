import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Laporan" };

export default function Page() {
  return (
    <>
      <PageHeader title="Laporan" />
      <ComingSoon items={["Rekap per bulan dan per layanan", "Cetak atau PDF"]} />
    </>
  );
}
