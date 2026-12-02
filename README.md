# FinWise AI — Sổ Thu Chi Thông Minh & Phân Bổ Dòng Tiền

Ứng dụng Web **Sổ Thu Chi Cá Nhân Tích Hợp AI (Smart AI Expense Tracker)** dành cho người dùng Việt Nam, giúp ghi chép thu chi siêu tốc bằng tiếng Việt tự nhiên, tự động chia dòng tiền vào các hũ tài chính, cảnh báo chi tiêu quá độ / thiếu hụt tiết kiệm theo thời gian thực và tư vấn tài chính cá nhân.

---

## Tính năng cốt lõi

1. **Sổ Thu Chi Thông Minh (Smart Ledger):**
   - Nhập liệu siêu tốc bằng tiếng Việt tự nhiên (hỗ trợ tách nhiều giao dịch trong 1 câu, VD: `"Sáng ăn bún bò 50k, đổ xăng 120k, chiều nhận tiền freelance 3.5tr"`).
   - Quét ảnh hóa đơn / biên lai chuyển khoản bằng Gemini Vision OCR (có chế độ Local Fallback khi chưa cấu hình API Key).
   - CRUD đầy đủ, lọc đa điều kiện (thời gian, loại, danh mục, hũ, phương thức thanh toán) và xuất báo cáo `.csv` chuẩn UTF-8 BOM mở trực tiếp bằng Excel không lỗi font.
2. **Hệ thống Phân bổ Thu nhập Tự động (Income Allocation Engine):**
   - Hiển thị **Bảng Xem trước Phân bổ Thu nhập** ngay khi thêm thu nhập mới, chia chính xác đến từng đồng VNĐ (zero rounding drift).
   - Hỗ trợ sẵn **5 phương pháp kinh điển**: Quy tắc **50/30/20**, **6 Chiếc Lọ (6 Jars)**, **Trả cho mình trước (Pay Yourself First)**, **80/20**, và **Tùy chỉnh (Custom Allocation — bắt buộc tổng 100%)**.
   - Công cụ mô phỏng chia lương và tính năng chuyển tiền giữa các hũ có cảnh báo xâm phạm quỹ tiết kiệm.
3. **Hệ thống Cảnh báo Thông minh (Smart Alert & Guardrail Engine):**
   - **Xài quá độ:** Ngưỡng 80% / 95% / >=100%, **Tốc độ đốt tiền (Burn Rate Index > 1.25x)**, chi tiêu bất thường (>15% thu nhập hoặc tăng >40% so với tháng trước) và thâm hụt dòng tiền.
   - **Tiết kiệm chưa đủ:** Giám sát tỷ lệ tiết kiệm thực tế vs. mục tiêu, tính chính xác khoản thiếu hụt (**Savings Gap**), số tiền cần cắt giảm mỗi ngày (**Daily Cut Needed**), hạn mức an toàn mỗi ngày (**Daily Safe-to-Spend**) và phát hiện **Xâm phạm quỹ Tiết kiệm (Savings Breach)**.
4. **Trợ lý AI Cố vấn Tài chính (AI Coach):**
   - Chấm điểm **Sức khỏe Tài chính (0–100)** theo 4 trụ cột cùng biểu đồ vòng tròn SVG.
   - Khung chat phân tích dựa trên dữ liệu tài chính thực tế (tích hợp **Google Gemini 2.5 Flash** + **Cố vấn Định lượng Local Fallback**).
5. **Giao diện FinTech Pro Max (Light & Dark Mode):**
   - Thiết kế theo hệ thống `design-system/finwise-ai/MASTER.md` (`ui-ux-pro-max`): Glassmorphism + Bento Grid, Monochrome Zinc + Precision Blue (`#2563EB`), font **IBM Plex Sans**, responsive desktop/mobile, chuẩn WCAG AA.

---

## Công nghệ sử dụng

- **Frontend & Backend:** Next.js 16 (App Router) + TypeScript Strict Mode
- **UI & Visualization:** Tailwind CSS v4 + Lucide Icons + Recharts
- **Database & ORM:** SQLite (Local-First) + Prisma ORM v6
- **AI Engine:** `@google/genai` (`gemini-2.5-flash`) + Local Vietnamese Regex Parser & Quantitative Advisor

---

## Hướng dẫn cài đặt & chạy cục bộ

```bash
# 1. Cài đặt dependencies
npm install

# 2. Tạo file biến môi trường (tùy chọn thêm GEMINI_API_KEY)
cp .env.example .env

# 3. Khởi tạo SQLite database & nạp dữ liệu mẫu (Demo Data)
npm run db:push
npm run db:seed

# 4. Chạy ứng dụng ở chế độ phát triển
npm run dev
```

Mở trình duyệt tại `http://localhost:3000`.

### Các lệnh kiểm thử & build

```bash
npm test       # Chạy unit test cho Allocation Engine, Alert Engine & Local AI Parser
npm run lint   # Kiểm tra ESLint
npm run build  # Build bản production (TypeScript strict + Turbopack)
```
