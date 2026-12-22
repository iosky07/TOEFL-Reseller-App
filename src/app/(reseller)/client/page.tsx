import type { Metadata } from "next";
import { ComingSoon, PageHeader } from "@/components/app-shell";

export const metadata: Metadata = { title: "Client" };

export default function Page() {
  return (
    <>
      <PageHeader title="Client" />
      <ComingSoon items={["Cari dan filter client", "Status bayar dan hasil", "Buat QRIS per client", "Export CSV"]} />
    </>
  );
}
