# VietVoice · Nhận dạng giọng nói tiếng Việt và phân tích lỗi

VietVoice chuyển lời nói tiếng Việt thành văn bản và giúp người dùng tìm những chỗ máy nghe sai. Bạn có thể ghi âm, mở tệp có sẵn hoặc dán bản chép từ một hệ thống khác. Khi có văn bản chuẩn, VietVoice chỉ ra từng tiếng bị thay thế, thiếu hoặc thừa và tính tỷ lệ lỗi cho từng câu.

**[Mở VietVoice](https://vietvoice-vuvandat109.onrender.com/)** · [Chạy trên máy](#cai-dat) · [Kết quả thực nghiệm](#ket-qua) · [API](#api) · [Triển khai Render](deploy/README.md)

![Giao diện VietVoice với vùng ghi âm, bản chép và văn bản chuẩn](docs/vietvoice.png)

## Thử phân tích lỗi trong một phút

1. Mở [website](https://vietvoice-vuvandat109.onrender.com/) và dán `tôi đi họp à em ở nhà` vào ô **Bản chép**.
2. Dán `Tôi đi học. Em ở nhà.` vào ô **Văn bản chuẩn** rồi chọn **Phân tích lỗi**.
3. Mở **Câu 1**. Máy đã thay “học” bằng “họp” và chèn thêm “à”. Câu thứ hai khớp hoàn toàn.
4. Chọn **Tải báo cáo CSV** để xem lại các lỗi trong bảng tính.

Kết quả toàn văn là **WER 33,33%** và **CER 15,79%**. Ví dụ này dùng hai chuỗi nhập tay để kiểm tra bộ đối chiếu. Bạn không cần cấp quyền micro.

<details>
<summary>Xem kết quả đối chiếu và bảng chi tiết lỗi</summary>

![Kết quả thật của ví dụ với một lỗi thay thế, một lỗi chèn và năm tiếng khớp](docs/doi-chieu.png)

</details>

## Chức năng

| Nhu cầu | Cách sử dụng |
| --- | --- |
| Chép lời trực tiếp | Chọn **Ghi âm**, cấp quyền micro, bắt đầu nói. Bản nháp có thể thay đổi khi hệ thống chốt đoạn. Có thể tạm dừng và tiếp tục. |
| Chép tệp dài | Chọn **Tải tệp** rồi **Nhận dạng giọng nói**. Giao diện ghép các đoạn khi máy chủ trả về. Có thể dừng và giữ phần đã chép. |
| Kiểm tra bản chép | Giữ nguyên kết quả máy để đo lỗi nhận dạng. Nhập lời chuẩn hoặc mở tệp DOCX, TXT tối đa 10 MiB. Dùng dấu kết câu hoặc xuống dòng để phân câu. |
| Tìm nguyên nhân sai | Lọc câu có lỗi, xem vị trí sai, so sánh âm đầu, âm chính, âm cuối và thanh điệu của các tiếng bị thay thế. |
| Lưu và xuất kết quả | Sao chép, xuất DOCX, TXT, lưu PDF qua hộp thoại in hoặc xuất CSV lỗi. Tùy chọn SRT xuất hiện khi bản chép còn khớp với mốc thời gian. |
| Quản lý phiên | Chọn **Lưu trên máy** để lưu phiên trong IndexedDB. Mở lại hoặc xóa phiên tại **Lịch sử** trên cùng trình duyệt và địa chỉ web. |

VietVoice giữ nguyên văn bản nhận dạng, không tự thêm dấu câu hay viết hoa. Nếu bạn chỉnh bản chép trước khi đối chiếu, chỉ số sẽ phản ánh **bản đã chỉnh**.

> **Dữ liệu cá nhân.** Trên website công khai, máy chủ nhận âm thanh để nhận dạng và nhận hai văn bản khi bạn đối chiếu. Không sử dụng bản ghi nhạy cảm trên bản demo. Lịch sử do bạn lưu nằm trên trình duyệt. Xóa dữ liệu trang web có thể xóa cả lịch sử.

<a id="cai-dat"></a>
## Chạy trên máy

Chọn **Docker Compose** nếu muốn chạy cả giao diện và API bằng một lệnh. Chọn **Python và Node.js** nếu muốn sửa mã nguồn. Cả hai cách đều bắt đầu từ thư mục gốc của kho.

```bash
git clone https://github.com/vuvandat109/Vietnamese-ASR-Analyzer.git
cd Vietnamese-ASR-Analyzer
```

### Cách 1. Docker Compose

Cài Docker với Compose v2 và khởi động Docker Engine. Giữ nguyên thư mục `dataset/` vì Compose gắn thư mục này vào máy chủ ở chế độ chỉ đọc.

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f api
```

| Dịch vụ | Địa chỉ mặc định |
| --- | --- |
| Giao diện React qua Nginx | [http://localhost:8080](http://localhost:8080) |
| FastAPI | [http://127.0.0.1:8001/health](http://127.0.0.1:8001/health) |
| Tài liệu API tương tác | [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs) |

Nhấn `Ctrl+C` để thoát màn hình nhật ký. Dùng `docker compose down` để dừng các dịch vụ. Compose giữ bộ nhớ đệm mô hình trong volume `model_cache`. Biến `ASR_PORT` thay đổi cổng API phía máy chủ, mặc định là `8001`.

### Cách 2. Python và Node.js

Môi trường khuyến nghị gồm Python 3.11 hoặc 3.12, Node.js 22.12 trở lên cùng npm và FFmpeg. Kiểm tra bằng `python --version`, `node --version`, `npm --version` và `ffmpeg -version`. Nếu Windows chưa nhận FFmpeg, xem [hướng dẫn cài FFmpeg](docs/FFMPEG_WINDOWS.md).

**Cửa sổ 1 · Backend trên Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-asr.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir web/backend --host 127.0.0.1 --port 8000 --reload
```

Nếu dùng Python 3.11, thay `py -3.12` bằng `py -3.11`.

**Backend trên Linux hoặc macOS**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-asr.txt
python -m uvicorn main:app --app-dir web/backend --host 127.0.0.1 --port 8000 --reload
```

**Cửa sổ 2 · Frontend trên cả ba hệ điều hành**

```bash
cd web/frontend
npm ci
npm run dev
```

Mở [http://localhost:5173](http://localhost:5173). Kiểm tra [trạng thái API](http://127.0.0.1:8000/health) và [Swagger UI](http://127.0.0.1:8000/docs). Nếu Vite chọn cổng khác, dùng địa chỉ trong terminal và kiểm tra `CORS_ORIGINS`.

### Chọn mô hình

| Cấu hình | Khi nào được sử dụng | Bộ giải mã |
| --- | --- | --- |
| Wav2Vec2 tiếng Việt 160h | Không có thư mục `models/vimd_epoch_3/`. Máy tải [checkpoint nền](https://huggingface.co/khanhld/wav2vec2-base-vietnamese-160h) khi cần. | Greedy |
| Wav2Vec2 tinh chỉnh trên ViMD | Có thư mục checkpoint Hugging Face đầy đủ, chứa mô hình dạng safetensors và processor tương ứng. | Greedy khi thiếu Trigram hoặc đặt `ASR_BEAM=0` |
| ViMD kết hợp Trigram | Có thêm `vimd_trigram.json.gz` trong thư mục checkpoint và không tắt Beam Search. | Greedy cho bản nháp, Beam Search và Trigram cho bản chốt |

**Kho công khai không kèm trọng số ViMD, mô hình Trigram, notebook huấn luyện hoặc âm thanh gốc.** Bản vừa clone chạy với mô hình nền nên kết quả có thể khác website. Lần nạp đầu cần Internet để tải checkpoint nền. Không tạo thư mục checkpoint trống vì backend sẽ cố đọc mô hình tại đó.

Nếu có checkpoint riêng, đặt vào thư mục trên trước khi khởi động backend. Với Docker Compose, thêm dòng sau vào danh sách `services.api.volumes` trong [compose.yaml](compose.yaml) rồi tạo lại dịch vụ.

```yaml
- ./models/vimd_epoch_3:/app/models/vimd_epoch_3:ro
```

### Cấu hình thường dùng

| Biến | Giá trị mặc định hoặc tác dụng |
| --- | --- |
| `VITE_API_URL` | Vite dùng `http://127.0.0.1:8000` khi phát triển. Bản build dùng cùng địa chỉ với giao diện nếu không đặt biến. Cấu hình trước khi chạy Vite hoặc build. |
| `CORS_ORIGINS` | Danh sách địa chỉ frontend được phép gọi API, phân cách bằng dấu phẩy. Bao gồm giao thức và cổng. |
| `ASR_DATASET_DIR` | Thư mục dữ liệu cho các API thống kê, mặc định là `dataset/`. |
| `ASR_BEAM` | Đặt bằng `0` để tắt Beam Search trên backend PyTorch. Khởi động lại sau khi đổi. |
| `MAX_UPLOAD_MB` | Mặc định 50 MiB cho tuyến `/transcribe`. Tuyến `/stream` có giới hạn riêng. |

## Kiến trúc và xử lý âm thanh

```mermaid
flowchart LR
    A["Micro"] --> B["Web Audio"]
    B --> C["FastAPI /live"]
    D["Tệp âm thanh"] --> E["FastAPI /stream"]
    E --> F["Đọc WAV hoặc chuyển đổi bằng FFmpeg"]
    C --> G["Wav2Vec2"]
    F --> G
    G --> H["Giải mã CTC"]
    H --> I["Bản chép"]
    I --> J["Đối chiếu /compare"]
    K["Lời chuẩn"] --> J
    J --> M["WER, CER và lỗi theo câu"]
```

- **Ghi âm trực tiếp.** Trình duyệt gửi PCM 16 bit, một kênh, 16 kHz theo từng đoạn. Bản nháp dùng Greedy để hiển thị sớm. Khi chốt đoạn, bộ giải mã có thể xét nhiều tiền tố và dùng hai tiếng trước làm ngữ cảnh.
- **Tệp dài.** Máy chủ chia tín hiệu thành các đoạn và trả từng dòng JSON. Trình duyệt cập nhật bản chép và tiến độ mà không phải đợi toàn bộ tệp.
- **Đối chiếu.** Bộ phân tích căn chỉnh toàn văn bằng khoảng cách Levenshtein rồi phân bổ lỗi về từng câu của lời chuẩn. Bước này có thể chạy riêng mà không cần suy luận âm thanh.

### Bản chạy trên máy và bản Render

| Thành phần | Chạy trên máy | Render |
| --- | --- | --- |
| Môi trường suy luận | PyTorch và Transformers, dùng CUDA nếu khả dụng khi chạy trực tiếp | ONNX Runtime trên CPU, một worker |
| Giới hạn `/stream` | 512 MiB, tối đa 4 giờ | 50 MiB, tối đa 4 giờ |
| Giới hạn `/live` | 12 giây mỗi yêu cầu | 6 giây mỗi yêu cầu |
| Độ rộng Beam Search khi bật | 64 | 24 |
| Tài liệu API | `/docs` | Tắt trên dịch vụ công khai |

Bản Render kiểm tra năng lượng trước chuẩn hóa và giữ nguyên cửa sổ cuối để hạn chế lỗi chèn ký tự do nhiễu nền. [Thư mục triển khai](deploy/README.md) giải thích cách ghép mã dùng chung với các tệp riêng cho Render. Khi dựng ảnh Docker, cần cung cấp tài nguyên mô hình riêng. Đẩy thay đổi vào kho này không tự cập nhật website.

<a id="ket-qua"></a>
## Kết quả thực nghiệm

Đề tài dùng **6.450 bản ghi ViMD** chia theo mã người nói. Tập huấn luyện có 6.000 bản ghi từ 5.558 người, tập xác thực có 300 bản ghi và tập kiểm thử có 150 bản ghi. Mỗi miền Bắc, Trung, Nam đóng góp 50 bản kiểm thử. Quá trình tinh chỉnh dùng CTC và AdamW trong ba vòng, chọn checkpoint vòng 3.

### So sánh trên cùng 150 bản ghi ViMD

| Cấu hình | Số lỗi trên 6.102 tiếng | WER | CER |
| --- | ---: | ---: | ---: |
| Wav2Vec2 nền | 2.010 | 32,94% | 18,75% |
| Tinh chỉnh, Greedy | 1.899 | 31,12% | 16,92% |
| Tinh chỉnh, Beam Search và Trigram | **1.172** | **19,21%** | **13,44%** |

So với mô hình nền, cấu hình kết hợp giảm **838 lỗi**, tương ứng **41,69%** số lỗi ban đầu. WER giảm **13,73 điểm phần trăm**. Phép so sánh này chưa tách riêng đóng góp của Beam Search và Trigram.

| WER theo nhóm giọng | Mô hình nền | Tinh chỉnh, Greedy | Tinh chỉnh, Beam Search và Trigram |
| --- | ---: | ---: | ---: |
| Bắc | 28,54% | 28,03% | 16,78% |
| Trung | 39,72% | 36,53% | 24,54% |
| Nam | 30,45% | 28,74% | 16,30% |

Các nhãn vùng miền dùng để phân tích thực nghiệm. Người dùng không cần chọn vùng miền khi nhận dạng. Mức lỗi của từng nhóm phụ thuộc vào mẫu khảo sát và điều kiện thu.

### Đánh giá bổ sung trên Common Voice

Trên 1.000 bản ghi, hệ thống ghi nhận 1.446 lỗi trong 7.547 tiếng chuẩn, gồm 850 lần thay thế, 572 lần chèn và 24 lần thiếu. WER đạt **19,16%** và CER đạt **8,50%**. Một người đóng góp 555 bản ghi. WER gộp của 87 người còn lại là 24,66%.

Các số liệu trên trích từ báo cáo đồ án VietVoice năm 2026, chương 3 và 6. Kết quả Common Voice dùng bản chép đã lưu trước lần sửa lỗi cuối câu. Cả hai tập đã được khảo sát trong quá trình phát triển, vì vậy cần tập kiểm tra mù mới để đánh giá các thay đổi tiếp theo.

### Cách đọc WER và CER

```text
WER = (S + D + I) / N × 100%
CER = (Sc + Dc + Ic) / Nc × 100%
```

`S` là số lần thay thế, `D` là số đơn vị thiếu, `I` là số đơn vị thừa và `N` là số đơn vị trong lời chuẩn. Chỉ số `c` dùng đơn vị ký tự. WER ở đây tính theo các tiếng tách bằng khoảng trắng sau chuẩn hóa Unicode NFC, chuyển chữ thường và bỏ dấu câu. Hệ thống giữ dấu tiếng Việt.

**Quy ước khoảng trắng ảnh hưởng đến CER.** Bảng ViMD bỏ khoảng trắng. Website và bảng Common Voice giữ khoảng trắng. Khi cùng tính cả khoảng trắng, CER của cấu hình kết hợp trên ViMD là 12,04%.

<a id="api"></a>
## API và ví dụ kiểm tra

Các ví dụ dùng backend phát triển ở cổng 8000. Với Docker Compose, thay bằng 8001. Hai tuyến /ready và /transcribe chỉ có trên bản local. Các tuyến ASR bên dưới dùng tiền tố `/api/v1/asr`.

| Phương thức và đường dẫn | Dữ liệu gửi lên | Kết quả |
| --- | --- | --- |
| `GET /health` | Không cần | Trạng thái tiến trình API |
| `GET /ready` | Không cần | Kiểm tra thư mục và tệp thống kê của bản local |
| `POST /api/v1/asr/warmup` | Không cần | Nạp mô hình vào bộ nhớ |
| `POST /api/v1/asr/live?final=false` | PCM 16 bit little-endian, mono, 16 kHz | Bản nháp. Đổi thành `true` để chốt đoạn |
| `POST /api/v1/asr/stream` | Nội dung nhị phân trực tiếp của tệp | Luồng NDJSON chứa `raw`, `words` và `progress` hoặc thông báo lỗi |
| `POST /api/v1/asr/compare` | Trường biểu mẫu `reference` và `prediction` | `wer`, `cer`, `sentences`, `alignment` và chi tiết lỗi |
| `POST /api/v1/asr/transcribe` | Multipart gồm `file`, tùy chọn `model` và `ground_truth` | Nhận dạng một tệp trên bản local |

**Đối chiếu bằng Python** khi backend đã chạy. Ví dụ chỉ dùng thư viện chuẩn.

```python
import json
from urllib.parse import urlencode
from urllib.request import urlopen

data = urlencode({
    "reference": "Tôi đi học. Em ở nhà.",
    "prediction": "tôi đi họp à em ở nhà",
}).encode("utf-8")

with urlopen("http://127.0.0.1:8000/api/v1/asr/compare", data=data) as response:
    result = json.load(response)

print(f"WER {result['wer']:.2%}, CER {result['cer']:.2%}")
# WER 33.33%, CER 15.79%
```

**Nhận dạng tệp bằng curl** từ thư mục chứa `mau.wav`. Trên Windows PowerShell, dùng `curl.exe`.

```bash
curl -N -H "Content-Type: application/octet-stream" --data-binary "@mau.wav" http://127.0.0.1:8000/api/v1/asr/stream
```

API trả WER và CER dưới dạng tỷ lệ thập phân. Mỗi ô đối chiếu hỗ trợ tối đa 150.000 ký tự và 20.000 đơn vị sau chuẩn hóa. Khi xử lý luồng, kiểm tra cả trường `error` của từng dòng vì lỗi giải mã có thể phát sinh sau khi HTTP đã trả trạng thái 200.

## Cấu trúc mã nguồn

| Đường dẫn | Vai trò |
| --- | --- |
| [Giao diện](web/frontend/README.md) và [mã React](web/frontend/src) | React, ghi âm, nhập văn bản, lịch sử và báo cáo |
| [main.py](web/backend/main.py) | Khởi tạo FastAPI, cấu hình CORS và các tuyến API |
| [streaming.py](web/backend/streaming.py) | Nhận PCM trực tiếp và trả luồng kết quả khi xử lý tệp |
| [asr_runtime.py](web/backend/asr_runtime.py) | Nạp Wav2Vec2, chuyển đổi âm thanh và chia đoạn |
| [vimd_beam.py](web/backend/vimd_beam.py) | Tìm kiếm tiền tố CTC kết hợp mô hình ngôn ngữ |
| [audio_analyzer.py](web/backend/audio_analyzer.py) | Chuẩn hóa văn bản, căn chỉnh, tính điểm và chia lỗi theo câu |
| [vietnamese_phoneme.py](web/backend/vietnamese_phoneme.py) | Phân tích các thành phần âm tiết tiếng Việt |
| [code](code) và [dataset](dataset) | Các thí nghiệm trước đây, kết quả CSV, thống kê JSON và từ điển |
| [tests](tests) | Kiểm thử API, căn chỉnh, phân đoạn và mốc thời gian |
| [deploy](deploy) | Công cụ đóng gói và cấu hình dành riêng cho Render |

## Kiểm thử và phát triển

Từ thư mục gốc, dùng môi trường Python đã cài `requirements-asr.txt`. Trên Windows PowerShell chạy các lệnh sau. Trên Linux và macOS, thay `.\.venv\Scripts\python.exe` bằng `python` sau khi kích hoạt môi trường.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest tests -q
```

Kiểm tra giao diện trong một terminal khác từ thư mục gốc.

```bash
cd web/frontend
npm ci
npm run lint
npm run build
```

Lệnh build xuất tệp tĩnh vào `web/frontend/dist/`. Xem [kiểm thử riêng cho bản Render](deploy/README.md) nếu thay đổi cách cắt đoạn hoặc lọc nhiễu.

<details>
<summary>Tạo lại thống kê từ dữ liệu CSV cũ</summary>

Chạy tại thư mục gốc với môi trường Python đã kích hoạt. Sao lưu các báo cáo JSON hiện có nếu muốn giữ bản trước.

```bash
python code/generate_sentence_analysis.py
python code/generate_error_statistics.py
```

Các lệnh này tổng hợp lại kết quả đã lưu. Chúng không huấn luyện mô hình hoặc chạy lại các thí nghiệm ViMD trong bảng trên.

</details>

## Xử lý sự cố

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| Micro không hoạt động | Mở bằng HTTPS hoặc localhost. Kiểm tra quyền micro của trình duyệt và hệ điều hành. |
| API chạy nhưng chưa nhận dạng được | `/health` chỉ kiểm tra tiến trình. Gọi `POST /api/v1/asr/warmup` và đọc log tải mô hình. Kiểm tra Internet hoặc thư mục checkpoint cục bộ. |
| Giao diện báo mất kết nối | Kiểm tra cổng 8000 khi chạy trực tiếp hoặc 8001 với Compose. Đối chiếu `VITE_API_URL` và `CORS_ORIGINS`. |
| Tệp bị từ chối với HTTP 413 | Kiểm tra kích thước, thời lượng, tuyến API và giới hạn của bản đang chạy. Chia nhỏ tệp nếu cần. |
| Không đọc được MP3 hoặc M4A | Chạy `ffmpeg -version` trong môi trường mở backend, kiểm tra tệp rồi khởi động lại dịch vụ. |
| Không thấy nút xuất SRT | Bản chép cần còn khớp với mốc thời gian. Khôi phục bản nhận dạng gốc hoặc nhận dạng lại. |

## Dữ liệu, mô hình và tài liệu tham khảo

- [ViMD, Dinh và cộng sự, EMNLP 2024](https://aclanthology.org/2024.emnlp-main.426/) · [Bộ dữ liệu gốc](https://huggingface.co/datasets/nguyendv02/ViMD_Dataset) · [Bản dùng trên Kaggle](https://www.kaggle.com/datasets/tranbanhutk18hcm/dsp-vimd). ViMD sử dụng giấy phép CC BY-NC-ND 4.0.
- [wav2vec 2.0, Baevski và cộng sự](https://arxiv.org/abs/2006.11477) · [Checkpoint tiếng Việt của khanhld](https://huggingface.co/khanhld/wav2vec2-base-vietnamese-160h), giấy phép CC BY-NC 4.0.
- [Common Voice, Ardila và cộng sự, LREC 2020](https://aclanthology.org/2020.lrec-1.520/).
- [CTC, Graves và cộng sự](https://doi.org/10.1145/1143844.1143891) · [Giải mã theo tiền tố, Hannun và cộng sự](https://arxiv.org/abs/1408.2873).

## Thông tin đồ án

| | |
| --- | --- |
| Đề tài | Nghiên cứu và xây dựng hệ thống nhận dạng giọng nói tiếng Việt và phân tích lỗi dựa trên mô hình Wav2Vec2 |
| Sinh viên | Vũ Văn Đạt |
| Giảng viên hướng dẫn | TS. Nguyễn Trịnh Đông |
| Học phần | Xử lý tiếng nói và âm thanh |
| Trường | Trường Đại học Thủy lợi |
| Năm | 2026 |
