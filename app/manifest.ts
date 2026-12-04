import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "FinWise AI — Sổ Thu Chi Thông Minh",
    short_name: "FinWise AI",
    description:
      "Ứng dụng quản lý thu chi cá nhân tích hợp AI, tự động phân bổ hũ tài chính, quét hóa đơn OCR và cố vấn tài chính.",
    start_url: "/",
    display: "standalone",
    background_color: "#070c12",
    theme_color: "#0d9488",
    orientation: "portrait-primary",
    lang: "vi",
    shortcuts: [
      {
        name: "Ghi chi tiêu nhanh",
        short_name: "Chi tiêu",
        description: "Mở ngay biểu mẫu ghi chi tiêu",
        url: "/?action=expense",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Quét hóa đơn OCR",
        short_name: "Quét HĐ",
        description: "Chụp hoặc tải ảnh hóa đơn bằng AI",
        url: "/?action=receipt",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Sổ giao dịch",
        short_name: "Giao dịch",
        description: "Xem lịch sử thu chi theo ngày",
        url: "/transactions",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
      },
      {
        name: "Hỏi Trợ lý AI",
        short_name: "Trợ lý AI",
        description: "Trao đổi với FinWise AI Coach",
        url: "/advisor",
        icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
      },
    ],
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
