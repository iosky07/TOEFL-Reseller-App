import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Booking baru" };

export default function Page() {
  return (
    <>
      <PageHeader title="Booking baru" />
      <ComingSoon items={["Pilih layanan dan paket", "Data client dan jadwal dengan sisa kuota", "Draft tersimpan otomatis", "Kirim link bayar QRIS ke client"]} />
    </>
  );
}
