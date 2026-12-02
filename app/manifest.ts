import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinWise AI — Sổ Thu Chi Thông Minh",
    short_name: "FinWise AI",
    description:
      "Ứng dụng quản lý thu chi cá nhân tích hợp AI, tự động phân bổ hũ tài chính, quét hóa đơn OCR và cố vấn tài chính.",
    start_url: "/",
    display: "standalone",
    background_color: "#09090b",
    theme_color: "#2563eb",
    orientation: "portrait-primary",
    lang: "vi",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
