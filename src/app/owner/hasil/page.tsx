import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Hasil ujian" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Area owner" title="Hasil ujian" />
      <ComingSoon items={["Isi skor dan status (berhasil, gagal, dibatalkan)", "Upload sertifikat dan kabari client"]} />
    </>
  );
}
