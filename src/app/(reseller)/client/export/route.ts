import { requireRole } from "@/lib/auth";
import { bookingListQuery, readBookingQuery } from "@/lib/bookings";
import { createClient } from "@/lib/supabase/server";
import { examLabel, formatDate, paymentLabel, TIME_ZONE } from "@/lib/format";

function cell(value: string | number | null) {
  const s = value == null ? "" : String(value);
  // Quote every cell and neutralise spreadsheet formulas.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

export async function GET(request: Request) {
  await requireRole("reseller");
  const sp = Object.fromEntries(new URL(request.url).searchParams);
  const query = readBookingQuery(sp);
  const supabase = await createClient();
  const { data, error } = await bookingListQuery(supabase, query).order("exam_at", { ascending: false }).limit(5000);
  if (error) return new Response("Gagal mengambil data", { status: 500 });

  const header = ["Kode", "Client", "WhatsApp", "Lembaga", "Layanan", "Paket", "Jadwal ujian", "Harga", "Diskon", "Total", "Dibayar", "Pembayaran", "Hasil"];
  const lines = (data ?? []).map((b) =>
    [
      b.code,
      b.client_name,
      b.client_whatsapp,
      b.institution || b.client_institution,
      b.service_name,
      b.package_label,
      formatDate(b.exam_at, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: TIME_ZONE }),
      b.price,
      b.discount,
      b.total,
      b.amount_paid,
      paymentLabel(b.payment_status, b.total, b.amount_paid).text,
      examLabel(b.exam_status, b.score).text,
    ]
      .map(cell)
      .join(","),
  );
  const csv = `\uFEFF${[header.map(cell).join(","), ...lines].join("\r\n")}\r\n`;
  const name = `booking${query.month ? `-${query.month}` : ""}.csv`;
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
