# Triển khai VietVoice trên Render

[Ứng dụng VietVoice](https://vietvoice-vuvandat109.onrender.com/) · [Kiểm tra dịch vụ](https://vietvoice-vuvandat109.onrender.com/health)

Bản Render dùng chung một dịch vụ cho React và FastAPI. ONNX Runtime chạy Wav2Vec2 trên CPU với một worker. Beam Search dùng Trigram để chốt bản chép. Bản này giới hạn yêu cầu tải tệp ở 50 MiB cho phần thân yêu cầu gửi trực tiếp tới /stream. Bản Docker tại thư mục gốc dùng PyTorch và có cấu hình riêng.

## Cấu trúc

- [render/Dockerfile](render/Dockerfile) tạo frontend, ghép hai phần trọng số và đóng gói máy chủ.
- [render/render.yaml](render/render.yaml) cấu hình dịch vụ Docker, gói Free, khu vực Singapore và đường dẫn kiểm tra sức khỏe.
- [render/web](render/web) chứa các tệp thay thế cho bản cloud, gồm phần xử lý cửa sổ cuối, lọc nhiễu trước chuẩn hóa, giới hạn bộ nhớ và giao diện thu âm.
- [render/files.txt](render/files.txt) liệt kê mã nguồn và từ điển cần đưa vào gói. Khi có hai bản của một tệp, script ưu tiên bản trong `render/web`.
- [render/tests/test_segments.py](render/tests/test_segments.py) kiểm tra khoảng yên, nhiễu cuối câu và tính liên tục của bản ghi dài.
- Script check_data.py phục vụ bộ dữ liệu nghiên cứu cũ. Bản Render không cần thư mục audio hoặc thống kê 1.000 mẫu.

## Tạo gói triển khai

Chạy từ thư mục gốc của kho chính bằng PowerShell với Python 3.11 trở lên.

```powershell
$build = python deploy/prepare_render.py
Set-Location $build
```

Mỗi lần chạy tạo một thư mục mới trong deploy/.render-build-*. Script chỉ sao chép các tệp nằm trong danh sách và không đụng tới dịch vụ đang chạy. Hãy dùng thư mục vừa tạo làm thư mục gốc của bản dựng Docker. Không trỏ Docker trực tiếp vào deploy/render vì thư mục đó chỉ chứa phần khác biệt.

## Tài nguyên riêng tư

Người quản lý mô hình bổ sung bốn tệp sau vào models/vimd_epoch_3/ bên trong gói vừa tạo.

- weights.0 và weights.1 là hai phần nhị phân liên tiếp của mô hình ONNX đã lượng tử hóa. Docker ghép theo đúng thứ tự để tạo speech.onnx.
- vocab.json chứa ánh xạ nhãn của chính checkpoint đó.
- vimd_trigram.json.gz chứa mô hình ngôn ngữ đã nén.

Kho công khai không cung cấp bốn tệp này. Không tải lên kho công khai thư mục dựng, trọng số, khóa truy cập hoặc ảnh Docker chứa mô hình. Có thể kiểm tra phân đoạn mà không cần trọng số bằng các lệnh sau trong môi trường Python riêng.

```powershell
python -m pip install -r requirements.txt
python -m unittest discover -s tests -p test_segments.py
```

## Chạy và kiểm tra

Khi đã bổ sung đủ tài nguyên, chạy trong thư mục gói.

```powershell
docker build -t vietvoice-render .
docker run --rm -p 127.0.0.1:10000:10000 vietvoice-render
```

Mở http://localhost:10000/health để kiểm tra FastAPI. Sau đó mở http://localhost:10000 và thử nhận dạng một câu để kiểm tra xem mô hình có tải thành công hay không. Tuyến /health chỉ kiểm tra tiến trình.

## Cập nhật dịch vụ

Dịch vụ hiện dùng kho triển khai riêng. Khi cập nhật, đồng bộ mã từ gói mới vào kho riêng, giữ nguyên tài nguyên mô hình và kiểm tra thay đổi trước khi đẩy. Tệp render.yaml đặt autoDeployTrigger ở chế độ off. Chọn Manual Deploy trong Render để triển khai commit mới nếu dịch vụ đang dùng cấu hình này. Việc đẩy mã lên kho công khai không tự triển khai lại website.
