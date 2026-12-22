"use server";

import { revalidatePath } from "next/cache";
import { createPublicClient } from "@/lib/supabase/public";

const TOKEN = /^[0-9a-f]{48}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Prototype only: marks the current QRIS as paid, as a payment gateway would. */
export async function simulatePayment(token: string, paymentId: string): Promise<{ error?: string }> {
  if (!TOKEN.test(token) || !UUID.test(paymentId)) return { error: "Link tidak valid." };
  const { data, error } = await createPublicClient().rpc("simulate_qris_payment", { p_token: token, p_payment_id: paymentId });
  if (error) return { error: error.message.includes("dimatikan") ? "Simulasi sudah dimatikan." : "Pembayaran gagal. Coba lagi." };
  if (!data) return { error: "QRIS ini sudah tidak berlaku. Minta QRIS baru ke reseller." };
  revalidatePath(`/bayar/${token}`);
  return {};
}
