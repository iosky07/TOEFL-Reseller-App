import assert from "node:assert/strict";
import { test } from "node:test";
import {
  currentMonth,
  examLabel,
  formatRupiah,
  formatRupiahShort,
  formatWhatsapp,
  isValidWhatsapp,
  jakartaInputToIso,
  monthRange,
  normalizeWhatsapp,
  paymentLabel,
  remaining,
  shiftMonth,
  waLink,
} from "../src/lib/format.ts";

test("rupiah formatting", () => {
  assert.equal(formatRupiah(1500000), "Rp 1.500.000");
  assert.equal(formatRupiahShort(150000), "150rb");
  assert.equal(formatRupiahShort(1200000), "1,2jt");
});

test("WhatsApp numbers are stored as 62…", () => {
  assert.equal(normalizeWhatsapp("0812-3456-7890"), "6281234567890");
  assert.equal(normalizeWhatsapp("+62 812 3456 7890"), "6281234567890");
  assert.equal(normalizeWhatsapp("812 3456 7890"), "6281234567890");
  assert.ok(isValidWhatsapp("6281234567890"));
  assert.ok(!isValidWhatsapp("0812"));
  assert.equal(formatWhatsapp("6281234567890"), "0812 3456 7890");
});

test("Jakarta time from a date-time field", () => {
  assert.equal(jakartaInputToIso("2026-12-29T08:00"), "2026-12-29T01:00:00.000Z");
  assert.equal(jakartaInputToIso("not a date"), null);
});

test("month helpers", () => {
  assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01T00:00:00+07:00", to: "2027-01-01T00:00:00+07:00" });
  assert.equal(shiftMonth("2026-01", -1), "2025-12");
  assert.equal(shiftMonth("2026-12", 1), "2027-01");
  // 31 Dec 20:00 UTC is already 1 Jan in Jakarta.
  assert.equal(currentMonth(new Date("2026-12-31T20:00:00Z")), "2027-01");
});

test("payment and exam labels", () => {
  assert.equal(remaining(500000, 600000), 0);
  assert.deepEqual(paymentLabel("partial", 400000, 250000), { text: "Kurang 150rb", tone: "warn" });
  assert.equal(paymentLabel("paid", 1, 1).text, "Lunas");
  assert.equal(paymentLabel("unpaid", 1, 0).text, "Belum bayar");
  assert.equal(examLabel("passed", 527).text, "Berhasil · 527");
});

test("WhatsApp link encodes the message", () => {
  assert.equal(waLink("6281", "Halo & bayar"), "https://wa.me/6281?text=Halo%20%26%20bayar");
});
