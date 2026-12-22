import "server-only";
import QRCode from "qrcode";

/** PNG data URL of a QR code, dark on white so it scans in either theme. */
export function qrDataUrl(text: string) {
  return QRCode.toDataURL(text, { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark: "#17191C", light: "#FFFFFF" } });
}
