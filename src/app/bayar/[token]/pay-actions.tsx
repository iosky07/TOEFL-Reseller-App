"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { simulatePayment } from "./actions";

const btn = "flex h-12 items-center justify-center rounded-xl border border-line bg-surface text-[15px] font-semibold hover:bg-hover disabled:opacity-60";

/** Refreshes the page now and then so the status turns Lunas by itself after paying. */
export function AutoRefresh({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => router.refresh(), seconds * 1000);
    return () => clearInterval(t);
  }, [router, seconds]);
  return null;
}

export function QrButtons({ token, paymentId, qrImage, code, simulate }: { token: string; paymentId: string; qrImage: string; code: string; simulate: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");

  return (
    <div className="flex flex-col gap-2 print:hidden">
      <div className="grid grid-cols-2 gap-2">
        <a href={qrImage} download={`QRIS-${code}.png`} className={btn}>
          Simpan QR
        </a>
        <button type="button" onClick={() => router.refresh()} className={btn}>
          Cek status
        </button>
      </div>
      {simulate && (
        <button
          type="button"
          disabled={pending}
          onClick={() =>
            start(async () => {
              setError("");
              const r = await simulatePayment(token, paymentId);
              if (r.error) setError(r.error);
              router.refresh();
            })
          }
          className="flex h-12 items-center justify-center rounded-xl border border-dashed border-info bg-info-soft text-[15px] font-semibold text-info disabled:opacity-60"
        >
          {pending ? "Memproses…" : "Simulasikan pembayaran (prototipe)"}
        </button>
      )}
      {error && <p className="text-center text-[13px] font-medium text-bad">{error}</p>}
    </div>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={`${btn} print:hidden`}>
      Download PDF
    </button>
  );
}
