/** WhatsApp sharing for the public devotee app (manual recipient, no automation). */

const FALLBACK_URL = "https://swami-seva-manmad.onrender.com";

export function publicAppUrl(): string {
  const configured = import.meta.env.VITE_PUBLIC_APP_URL as string | undefined;
  if (configured && configured.trim()) return configured.trim().replace(/\/+$/, "");
  return `${window.location.origin}${window.location.pathname}`.replace(/\/index\.html$/, "");
}

export function shareMessage(): string {
  return [
    "🙏 श्री स्वामी समर्थ 🙏",
    "",
    "श्री स्वामी समर्थ सेवा केंद्र, मनमाड यांच्या डिजिटल प्लॅटफॉर्मवर पहाऱ्याची सेवा, पारायण, आरतीचे मानकरी आणि आगामी कार्यक्रमांची माहिती उपलब्ध आहे.",
    "",
    `App लिंक: ${publicAppUrl() || FALLBACK_URL}`,
  ].join("\n");
}

export function shareOnWhatsApp(): void {
  const url = `https://wa.me/?text=${encodeURIComponent(shareMessage())}`;
  window.open(url, "_blank", "noopener,noreferrer");
}
