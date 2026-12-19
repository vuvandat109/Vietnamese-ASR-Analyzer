# VietVoice — Nhận dạng tiếng Việt và phân tích lỗi

[Website VietVoice](https://vietvoice-vuvandat109.onrender.com/) · [Triển khai Render và mô hình ONNX](deploy/README.md)

Ứng dụng React và FastAPI sử dụng Wav2Vec2.

- Ghi âm trực tiếp, tạm dừng, tiếp tục và xem bản chép khi đang nói. Dùng localhost hoặc HTTPS để cấp quyền micro.
- Nhận dạng MP3, WAV, M4A, FLAC, OGG, AAC và WebM tối đa 512 MB và 4 giờ. Có thể dừng xử lý và giữ phần đã chép.
- Giữ nguyên chữ từ mô hình, không tự chèn dấu câu hay viết hoa. Chỉnh sửa, sao chép và xuất Word, TXT hoặc PDF.
- Đối chiếu với văn bản chuẩn để xem WER, CER và các lỗi âm đầu, âm chính, âm cuối, thanh điệu.

## Mô hình

Backend ưu tiên checkpoint cục bộ tại `models/vimd_epoch_3/`. Đặt thêm `vimd_trigram.json.gz` trong cùng thư mục để bật Beam Search.
Git không lưu trọng số, mô hình ngôn ngữ hay tệp thu âm. Khi thiếu thư mục checkpoint, ứng dụng tải `khanhld/wav2vec2-base-vietnamese-160h`. Kết quả có thể khác bản đã tinh chỉnh.
Các báo cáo cũ trong `dataset/` phục vụ nghiên cứu riêng.

## Chạy trên Windows

Yêu cầu Python với PyTorch/Transformers tương thích, Node.js, FFmpeg.
Mở hai cửa sổ CMD tại thư mục gốc dự án.

CMD thứ nhất:

```cmd
python -m pip install -r requirements-asr.txt
cd web\backend
python -m uvicorn main:app --reload
```

CMD thứ hai:

```cmd
cd web\frontend
npm ci
npm run dev
```

Truy cập `http://localhost:5173`. API phát triển chạy trên
`http://127.0.0.1:8000`. Giao diện yêu cầu tải mô hình khi mở trang.

## Tạo lại thống kê từ CSV hiện có

Chạy trong thư mục `Vietnamese-ASR-Analyzer`:

```cmd
python code\generate_sentence_analysis.py
python code\generate_error_statistics.py
```

Các lệnh này không huấn luyện hay chạy lại Wav2Vec2 trên 1.000 MP3.

## Kiểm thử

```cmd
python -m pip install -r requirements-dev.txt
python -m pytest tests -q
cd web\frontend
npm ci
npm run lint
npm run build
```

## Docker

Chạy `docker compose up --build` rồi mở http://localhost:8080. Nếu chỉ chạy Dockerfile ở thư mục gốc, dùng cổng 10000. Để dùng checkpoint riêng trong container, gắn thư mục mô hình tại `/app/models/vimd_epoch_3`.
