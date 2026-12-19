# Docker và Render cho VietVoice

[Hướng dẫn triển khai Render hiện tại](../deploy/README.md) mô tả cách tạo gói triển khai, chuẩn bị mô hình ONNX, kiểm tra phân đoạn âm thanh và cập nhật dịch vụ.

- Để chạy bản phát triển trên máy, xem [Docker Compose và Python](../README.md#cai-dat).
- Để triển khai trên Render, sử dụng [cấu hình Docker cho ONNX](../deploy/render/Dockerfile) trong gói do [prepare_render.py](../deploy/prepare_render.py) tạo ra. Cần bổ sung tài nguyên mô hình riêng trước khi build.
- Để kiểm tra dịch vụ, mở [trạng thái FastAPI](https://vietvoice-vuvandat109.onrender.com/health) rồi thử một đoạn ghi âm ngắn trên [giao diện](https://vietvoice-vuvandat109.onrender.com/).

[Tài liệu triển khai cũ](https://github.com/vuvandat109/Vietnamese-ASR-Analyzer/blob/8c1bf0f/docs/RENDER_DOCKER.md) mô tả phiên bản trước khi chuyển sang ONNX.
