import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Profil & toko" };

export default function Page() {
  return (
    <>
      <PageHeader title="Profil & toko" />
      <ComingSoon items={["Nama, WhatsApp, logo dan warna toko", "Ganti password"]} />
    </>
  );
}
