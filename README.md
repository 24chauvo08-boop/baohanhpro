# BảoHành Pro

Ứng dụng quản lý bảo hành & sửa chữa thiết bị, viết bằng HTML/CSS/JavaScript thuần — không cần build, không phụ thuộc thư viện ngoài. Toàn bộ dữ liệu lưu trong `localStorage` của trình duyệt.

## Chạy ứng dụng

Cách 1 — mở trực tiếp:

```
Mở file index.html bằng trình duyệt (Chrome / Edge / Firefox / Safari).
```

Cách 2 — chạy qua HTTP server (khuyến nghị):

```powershell
cd baohanhpro
python -m http.server 8080
# sau đó mở http://localhost:8080
```

Nếu không có Python, dùng Node:

```powershell
npx serve .
```

## Đăng nhập demo

| Tài khoản | Mật khẩu |
| --------- | -------- |
| `admin`   | `admin123` |

> Dữ liệu mẫu (khách hàng, thiết bị, phiếu sửa chữa, linh kiện và lịch sử kho) được tạo tự động trong lần chạy đầu tiên.

## Tính năng chính

### Vận hành
- **Tổng quan**: KPI doanh thu, phiếu đang xử lý, thiết bị trong xưởng; biểu đồ doanh thu 6 tháng và cơ cấu trạng thái; danh sách phiếu cần chú ý.
- **Phiếu sửa chữa**: danh sách + lọc theo trạng thái/độ ưu tiên/tìm kiếm, phân trang; tạo, sửa, cập nhật trạng thái kèm dòng thời gian; thêm linh kiện và dịch vụ sử dụng (tự trừ tồn kho, tính chi phí); in phiếu tiếp nhận A4 kèm bảng linh kiện; xuất CSV.
- **Bảng công việc (Kanban)**: kéo thả phiếu giữa các cột trạng thái, đếm số lượng mỗi cột, đánh dấu phiếu quá hạn; chuyển trạng thái nhanh ngay trên thẻ.
- **Lịch hẹn**: lịch nhận máy / trả máy / tư vấn theo ngày giờ, gắn khách hàng và phiếu sửa chữa; trạng thái đã hẹn / hoàn tất / huỷ, cảnh báo lịch quá hạn.

### Danh mục
- **Khách hàng**: hồ sơ khách, số thiết bị, lịch sử phiếu; thêm/sửa/xoá; tìm kiếm và phân trang; xuất CSV.
- **Thiết bị**: quản lý thiết bị theo khách hàng, tình trạng bảo hành (còn hạn / sắp hết hạn / hết hạn), thêm/sửa/xoá; tìm kiếm và phân trang.
- **Kho linh kiện**: tồn kho, giá nhập, cảnh báo sắp hết hàng, nhập/xuất kho nhanh, phân trang; lịch sử nhập/xuất/hoàn/điều chỉnh kho có lọc và xuất CSV.
- **Bảng giá dịch vụ**: danh mục dịch vụ (SKU, nhóm, đơn giá, thời lượng, mô tả), bật/tắt hoạt động; chọn dịch vụ khi lập phiếu để tính vào báo giá.
- **Nhà cung cấp & nhập kho**: hồ sơ nhà cung cấp; lập phiếu nhập kho nhiều dòng linh kiện (số lượng, đơn giá), nháp → nhập kho (tự tăng tồn và ghi biến động). Phiếu đã nhập kho được khoá, không xoá.

### Tài chính & bảo hành
- **Hóa đơn & thanh toán**: lập hóa đơn cho phiếu sửa chữa (tạm tính, giảm giá, thuế), ghi nhận nhiều lần thanh toán theo phương thức; trạng thái chưa thu / thu một phần / đã thu, cảnh báo quá hạn; in hóa đơn và xuất CSV.
- **Phiếu bảo hành**: cấp phiếu theo phiếu sửa chữa, thời hạn tháng, ngày bắt đầu/kết thúc tự tính; trạng thái còn hạn / sắp hết hạn (≤30 ngày) / hết hạn; in phiếu và xuất CSV.

### Phân tích
- **Báo cáo**: doanh thu theo tháng, hiệu suất kỹ thuật, top khách hàng, top linh kiện sử dụng và tổng chi phí linh kiện.
- **Nhật ký hoạt động**: ghi lại thao tác tạo/sửa/xoá, đổi trạng thái, thanh toán, nhập/xuất kho, cài đặt, sao lưu/khôi phục; lọc theo thao tác/đối tượng và xuất CSV.

### Hệ thống
- **Cài đặt**: thông tin cửa hàng, ngưỡng cảnh báo tồn kho thấp, sao lưu/khôi phục JSON, **nhập dữ liệu CSV**, đặt lại dữ liệu mẫu, giao diện sáng/tối/theo hệ thống.
- **Tiện ích**: tìm kiếm nhanh toàn cục (`Ctrl/Cmd + K`), thông báo, toast, in phiếu, xuất CSV (UTF-8 BOM cho Excel).

## Nhập dữ liệu CSV

Vào **Cài đặt → Nhập dữ liệu từ CSV** (hoặc `Ctrl/Cmd + K` → “Nhập dữ liệu CSV”). Hỗ trợ 3 loại: **khách hàng**, **thiết bị**, **linh kiện**.

- Dán nội dung CSV hoặc chọn tệp `.csv`; tự nhận dấu phân cách `,` hoặc `;`, xử lý trường có dấu ngoặc kép.
- Tiêu đề cột linh hoạt (ví dụ `name`/`ten`/`họ tên`, `phone`/`sdt`/`điện thoại`, `serial`/`imei`, `sku`/`mã`).
- Xem trước trước khi nhập, báo rõ dòng lỗi (thiếu trường bắt buộc) và dòng bị bỏ qua do trùng (SĐT khách hàng, serial thiết bị, SKU linh kiện).

## Điều hướng

Sidebar chia nhóm: **Vận hành** (Tổng quan, Phiếu sửa chữa, Công việc, Lịch hẹn) · **Danh mục** (Khách hàng, Thiết bị, Kho linh kiện, Dịch vụ, Nhà cung cấp) · **Tài chính & bảo hành** (Hóa đơn, Bảo hành) · **Phân tích** (Báo cáo, Nhật ký) · **Cài đặt**. Mỗi mục có badge số lượng cập nhật theo dữ liệu.

## Cấu trúc

```
baohanhpro/
├─ index.html        # khung ứng dụng, màn hình đăng nhập, SVG sprite
├─ css/styles.css    # design system, layout, responsive, dark mode
├─ js/
│  ├─ store.js       # dữ liệu, seed, tiện ích, xác thực
│  ├─ charts.js      # biểu đồ SVG tự viết (bar, donut, hbar, sparkline)
│  └─ app.js         # routing, các trang, modal, form, tương tác
└─ README.md
```

## Phím tắt

| Phím | Tác dụng |
| ---- | -------- |
| `Ctrl/Cmd + K` | Mở tìm kiếm nhanh |
| `Esc` | Đóng modal / drawer / bảng tìm kiếm |
| `Tab` / `Shift + Tab` | Di chuyển focus (modal có focus trap) |

## Ghi chú kỹ thuật

- Không dùng framework, không bước build — chỉ mở file là chạy.
- Phiếu sửa chữa lưu danh sách linh kiện đã dùng (`parts`) và dịch vụ (`services`); mọi biến động kho được ghi vào `movements` và hiển thị tại **Kho linh kiện → Lịch sử kho**. Dữ liệu cũ được tự nâng cấp khi tải.
- Dữ liệu lưu ở key `baohanhpro.v3` trong `localStorage`. Dùng **Cài đặt → Sao lưu** để xuất JSON và **Khôi phục** để nhập lại. Việc nâng cấp schema (thêm dịch vụ, nhà cung cấp, hóa đơn, bảo hành, lịch hẹn, nhật ký) diễn ra tự động qua `Store.normalize()`.
- **Mô hình dữ liệu chính**:
  - `services[]` — bảng giá dịch vụ (`id`, `sku`, `name`, `category`, `price`, `duration`, `active`).
  - `suppliers[]` — nhà cung cấp; `purchases[]` — phiếu nhập kho (`status: draft | received`, `items[]`, `total`).
  - `invoices[]` — hóa đơn gắn phiếu sửa chữa, `payments[]` ghi từng lần thu; tổng tiền = tạm tính − giảm giá + thuế.
  - `certificates[]` — phiếu bảo hành (`months`, `startAt`, `endAt`); trạng thái suy ra từ ngày hết hạn.
  - `appointments[]` — lịch hẹn (`type`, `at`, `duration`, `status`).
  - `activity[]` — nhật ký thao tác (`actor`, `action`, `entity`, `entityId`, `summary`).
- Quy tắc nghiệp vụ: mỗi phiếu sửa chữa tối đa một hóa đơn; phiếu nhập kho đã `received` bị khoá (không sửa/xoá); tổng hóa đơn và trạng thái bảo hành luôn được tính lại từ dữ liệu gốc.
- Biểu đồ là SVG thủ công, không phụ thuộc Chart.js.
- Hỗ trợ giao diện sáng/tối, tôn trọng `prefers-reduced-motion`, thao tác bàn phím và kích thước chạm tối thiểu 44px.
