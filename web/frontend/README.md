# Giao diện VietVoice

Ứng dụng React dùng Vite để chạy ở môi trường phát triển và đóng gói giao diện. Xem [README chính](../../README.md) để khởi động FastAPI, chuẩn bị FFmpeg và chọn mô hình.

## Chạy giao diện

Mở terminal ở thư mục `web/frontend` với Node.js 22.12 trở lên và npm.

```bash
npm ci
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173). Mặc định giao diện gọi `http://127.0.0.1:8000`. Để đổi API, tạo `.env.local` trong thư mục này và đặt `VITE_API_URL=http://127.0.0.1:8001` nếu dùng API từ Docker Compose. Bỏ dấu gạch chéo cuối địa chỉ và khởi động lại Vite. Biến có tiền tố `VITE_` xuất hiện trong mã phía trình duyệt, vì vậy chỉ dùng giá trị công khai.

## Các tệp chính

| Tệp | Chức năng |
| --- | --- |
| [App.jsx](src/App.jsx) | Quản lý phiên, bản chép, lời chuẩn và yêu cầu đối chiếu |
| [AudioInput.jsx](src/AudioInput.jsx) | Điều khiển micro, tạm dừng, phát lại và chọn tệp |
| [speech.js](src/speech.js) | Gửi đoạn PCM, xử lý bản nháp và đọc luồng NDJSON |
| [speech-pcm.js](public/speech-pcm.js) | Thu và chuyển đổi mẫu âm thanh trong AudioWorklet |
| [Report.jsx](src/Report.jsx) | Hiển thị WER, CER, báo cáo từng câu và chi tiết lỗi |
| [Library.jsx](src/Library.jsx) | Quản lý phiên đã lưu trên IndexedDB |
| [referenceFile.js](src/referenceFile.js) | Đọc DOCX và TXT ở trình duyệt |
| [downloadText.js](src/downloadText.js) và [subtitles.js](src/subtitles.js) | Xuất bản chép và phụ đề |

## Kiểm tra trước khi gửi thay đổi

```bash
npm run lint
npm run build
```

Bản build nằm trong `dist/`. Nếu không cấu hình `VITE_API_URL`, trình duyệt gọi API trên cùng địa chỉ với giao diện. Khi dùng Compose, [Nginx](nginx.conf) chuyển các yêu cầu `/api/` tới FastAPI.

Thử lại ví dụ [đối chiếu hai câu](../../README.md) để kiểm tra kết nối API. Với thay đổi liên quan đến ghi âm, hãy thử thêm tạm dừng, tiếp tục, chốt bản chép và xuất SRT khi còn mốc thời gian.
