import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Reseller" };

export default function Page() {
  return (
    <>
      <PageHeader eyebrow="Area owner" title="Reseller" />
      <ComingSoon items={["Buat, nonaktifkan dan reset akun reseller"]} />
    </>
  );
}
