# VietVoice · Vietnamese Speech Recognition and Error Analysis

VietVoice transcribes Vietnamese speech and helps you find where a transcript differs from what was said. Record from a microphone, upload an audio file, or paste a transcript from another speech recognition system. Supply a reference transcript to see substitutions, deletions, and insertions for each sentence.

**[Try the live demo](https://vietvoice-vuvandat109.onrender.com/)** · [Quick start](#quick-start) · [Architecture](#architecture) · [Evaluation](#evaluation) · [API](#api) · [Development](#development)

![VietVoice recording controls, transcript editor, and reference text input](docs/vietvoice.png)

## Try error analysis without a microphone

The interface is in Vietnamese. This example uses text you can paste directly into the two input fields.

1. Open the [demo](https://vietvoice-vuvandat109.onrender.com/) and paste `tôi đi họp à em ở nhà` into **Bản chép** (transcript).
2. Paste `Tôi đi học. Em ở nhà.` into **Văn bản chuẩn** (reference).
3. Select **Phân tích lỗi** (analyze errors) and expand **Câu 1** (sentence 1).
4. Select **Tải báo cáo CSV** to download the error report.

The transcript replaces *học* with *họp* and adds *à*. The second sentence matches exactly. Across both sentences, two edits over six reference tokens give a **word error rate of 33.33%**. The **character error rate is 15.79%**.

<details>
<summary>View the sentence breakdown and alignment for this example</summary>

![Comparison report showing five matches, one substitution, one insertion, and no deletions](docs/doi-chieu.png)

</details>

## Features

| Task | What you can do |
| --- | --- |
| Live transcription | Select **Ghi âm**, allow microphone access, and start speaking. Pause and resume as needed. The preview may change when the decoder finalizes a segment. |
| Long recordings | Select **Tải tệp** and then **Nhận dạng giọng nói**. Read results as each segment arrives. Stop early to keep the completed portion. |
| Reference import | Enter the reference manually or import a DOCX or UTF-8 TXT file up to 10 MiB. Use sentence punctuation or line breaks to separate sentences. |
| Error analysis | Filter sentences with errors, inspect the alignment, and compare Vietnamese syllable components such as the initial consonant, vowel nucleus, final sound, and tone. |
| Export | Copy text, download DOCX or TXT, print to PDF, or export errors as CSV. SRT subtitles are available while the transcript matches its timestamps. |
| Local history | Select **Lưu trên máy** to save a session in IndexedDB. Use **Lịch sử** to reopen or delete sessions in the same browser on the same origin. |

VietVoice preserves the model output without adding punctuation or capitalization. To measure recognition quality, compare the original transcript before editing it.

> **Privacy.** The public demo sends audio to the server for transcription and both texts for comparison. Avoid uploading sensitive recordings or documents. Saved sessions stay in your browser and may disappear if you clear site data.

## Quick start

Use Docker Compose to run the complete application, or use Python and Node.js to work on the backend and frontend separately. Both options start at the repository root.

```bash
git clone https://github.com/vuvandat109/Vietnamese-ASR-Analyzer.git
cd Vietnamese-ASR-Analyzer
```

### Option 1. Docker Compose

Start Docker Engine with Compose v2 installed. Keep the `dataset/` directory in place. Compose mounts it read-only into the API container.

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f api
```

| Service | Default URL |
| --- | --- |
| React frontend served by Nginx | [http://localhost:8080](http://localhost:8080) |
| FastAPI health check | [http://127.0.0.1:8001/health](http://127.0.0.1:8001/health) |
| Interactive API documentation | [http://127.0.0.1:8001/docs](http://127.0.0.1:8001/docs) |

Press `Ctrl+C` to stop following the logs. Run `docker compose down` to stop the services. Compose keeps downloaded models in the `model_cache` volume. Set `ASR_PORT` to change the host API port from `8001`.

### Option 2. Python and Node.js

Recommended tools are Python 3.11 or 3.12, Node.js 22.12 or later, npm, and FFmpeg. Check your installation with `python --version`, `node --version`, `npm --version`, and `ffmpeg -version`.

**Terminal 1 · Windows PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-asr.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --app-dir web/backend --host 127.0.0.1 --port 8000 --reload
```

If you have Python 3.11, replace `py -3.12` with `py -3.11`. If FFmpeg is missing, see the [Windows setup guide in Vietnamese](docs/FFMPEG_WINDOWS.md).

**Terminal 1 · Linux or macOS**

```bash
python3 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements-asr.txt
python -m uvicorn main:app --app-dir web/backend --host 127.0.0.1 --port 8000 --reload
```

**Terminal 2 · All platforms**

Open a second terminal at the repository root.

```bash
cd web/frontend
npm ci
npm run dev
```

Open [http://localhost:5173](http://localhost:5173). The development backend provides a [health check](http://127.0.0.1:8000/health) and [Swagger UI](http://127.0.0.1:8000/docs). If Vite selects a different port, use the URL it prints and check `CORS_ORIGINS`.

### Model selection

**The public repository excludes the fine-tuned ViMD weights, the Trigram language model, training notebooks, and original recordings.** A fresh clone uses the base checkpoint. Its predictions can differ from the deployed demo and the reported experimental results.

| Configuration | What the backend looks for | Decoding |
| --- | --- | --- |
| Vietnamese Wav2Vec2 160h | If `models/vimd_epoch_3/` is absent, the backend downloads the [base checkpoint](https://huggingface.co/khanhld/wav2vec2-base-vietnamese-160h) on first use. | Greedy |
| Fine-tuned ViMD | A complete Hugging Face checkpoint in `models/vimd_epoch_3/` with safetensors weights and the matching processor. | Greedy if the Trigram file is missing or `ASR_BEAM=0` |
| ViMD with Trigram | The fine-tuned checkpoint plus `vimd_trigram.json.gz` in the same directory, with beam search enabled. | Greedy previews, then beam search with Trigram scoring for final results |

The first download requires internet access. Leave the checkpoint directory absent until you have all required files. An empty directory makes the backend attempt to load an incomplete local model.

To use a private PyTorch checkpoint in Docker Compose, add the following entry under `services.api.volumes` in [compose.yaml](compose.yaml) and recreate the API container.

```yaml
- ./models/vimd_epoch_3:/app/models/vimd_epoch_3:ro
```

### Configuration

| Variable | Purpose |
| --- | --- |
| `VITE_API_URL` | API base URL. Vite defaults to `http://127.0.0.1:8000` during development. Production builds use the page origin unless you set this variable before building. |
| `CORS_ORIGINS` | Comma-separated list of allowed frontend origins, including the protocol and port. |
| `ASR_DATASET_DIR` | Directory used by the local analytics API. Defaults to `dataset/`. |
| `ASR_BEAM` | Set to `0` to disable beam search in the PyTorch backend. Restart the backend after changing it. |
| `MAX_UPLOAD_MB` | Upload limit for `/transcribe`, defaulting to 50 MiB. The streaming endpoint has its own limit. |

## Architecture

```mermaid
flowchart LR
    A["Microphone"] --> B["Web Audio"]
    B --> C["FastAPI /live"]
    D["Audio file"] --> E["FastAPI /stream"]
    E --> F["Read WAV or convert with FFmpeg"]
    C --> G["Wav2Vec2"]
    F --> G
    G --> H["CTC decoding"]
    H --> I["Transcript"]
    I --> J["FastAPI /compare"]
    K["Reference text"] --> J
    J --> M["WER, CER and sentence-level errors"]
```

- **Live audio.** The browser sends 16-bit mono PCM at 16 kHz in short segments. Greedy decoding provides an early preview. When enabled, beam search keeps several candidate prefixes and uses the previous two tokens to score the next token.
- **Uploaded files.** The server splits audio into segments and returns one JSON object per line. The browser updates the transcript and progress as results arrive.
- **Text comparison.** The analyzer aligns the full transcript against the reference using Levenshtein distance, then assigns edits to reference sentences. This step can run independently of speech inference.

### Local and hosted configurations

| Setting | Local application | Render deployment |
| --- | --- | --- |
| Inference | PyTorch and Transformers. Direct Python runs can use CUDA when available. | ONNX Runtime on CPU with one worker |
| File limit for `/stream` | 512 MiB, up to 4 hours | 50 MiB, up to 4 hours |
| Audio limit for `/live` | 12 seconds per request | 6 seconds per request |
| Beam width when enabled | 64 | 24 |
| Interactive API docs | `/docs` | Disabled |

The hosted version checks signal energy before normalization and preserves the last audio window to reduce spurious characters at the end of speech. The [Render deployment guide in Vietnamese](deploy/README.md) explains how to combine the shared source files with the Render-specific implementation. Building that image requires private model assets. Pushing to this public repository does not redeploy the demo.

## Evaluation

The project used **6,450 ViMD recordings** with separate speaker IDs for training, validation, and testing. Training used 6,000 recordings from 5,558 speakers. Validation used 300 recordings and testing used 150, with 50 test recordings from each region. Fine-tuning used CTC loss and AdamW over three epochs. The selected checkpoint came from epoch 3.

### ViMD test results

All three configurations were evaluated on the same 150 recordings.

| Configuration | Edits over 6,102 reference tokens | WER | CER |
| --- | ---: | ---: | ---: |
| Base Wav2Vec2 | 2,010 | 32.94% | 18.75% |
| Fine-tuned with greedy decoding | 1,899 | 31.12% | 16.92% |
| Fine-tuned with beam search and Trigram | **1,172** | **19.21%** | **13.44%** |

The combined configuration made **838 fewer errors** than the base model. This represents a **41.69% relative reduction in errors** and a **13.73 percentage point drop in WER**. The experiment changed beam search and language model scoring together, so it cannot isolate their individual contributions.

| WER by speaker region | Base | Fine-tuned, greedy | Fine-tuned, beam search and Trigram |
| --- | ---: | ---: | ---: |
| Northern Vietnam | 28.54% | 28.03% | 16.78% |
| Central Vietnam | 39.72% | 36.53% | 24.54% |
| Southern Vietnam | 30.45% | 28.74% | 16.30% |

Regional labels support evaluation. Users do not need to select a dialect. Differences between groups may also reflect recording conditions and sentence content.

### Additional evaluation on Common Voice

Across 1,000 recordings, the system made 1,446 edits over 7,547 reference tokens. These included 850 substitutions, 572 insertions, and 24 deletions. Overall WER was **19.16%** and CER was **8.50%**. One speaker contributed 555 recordings. The remaining 87 speakers had a pooled WER of 24.66%.

These figures come from chapters 3 and 6 of the 2026 VietVoice project report. The Common Voice results use predictions saved before the fix for trailing characters. Both datasets informed development. Future changes need evaluation on a new held-out set.

### How to read WER and CER

```text
WER = (S + D + I) / N × 100%
CER = (Sc + Dc + Ic) / Nc × 100%
```

`S` counts substitutions, `D` deletions, `I` insertions, and `N` reference tokens. The subscript `c` denotes character counts. For Vietnamese, the analyzer normalizes Unicode to NFC, converts text to lowercase, removes punctuation, and counts whitespace-separated tokens. It preserves Vietnamese diacritics. A word written as two separate syllables contributes two tokens.

**Space handling affects CER.** The ViMD table excludes spaces. The website and Common Voice results include them. With spaces included, the combined model's ViMD CER was 12.04%.

## API

The examples use the development server on port `8000`. For Docker Compose, use port `8001`. The local backend also provides `/ready` and `/api/v1/asr/transcribe`, which are unavailable on the public demo.

| Method and path | Input | Response |
| --- | --- | --- |
| `GET /health` | None | API process status |
| `GET /ready` | None | Availability of local dataset directories and analytics files |
| `POST /api/v1/asr/warmup` | None | Loads the speech model into memory |
| `POST /api/v1/asr/live?final=false` | Raw little-endian 16-bit mono PCM at 16 kHz | Preview transcript. Set `final=true` to finalize a segment. |
| `POST /api/v1/asr/stream` | Raw file bytes | NDJSON stream containing `raw`, `words`, and `progress` or an error message |
| `POST /api/v1/asr/compare` | Form fields `reference` and `prediction` | `wer`, `cer`, `sentences`, `alignment`, and error details |
| `POST /api/v1/asr/transcribe` | Multipart `file` with optional `model` and `ground_truth` | Single-file transcription on the local backend |

### Compare two texts with Python

Start the backend, then run this example with the Python standard library.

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

The API returns WER and CER as fractions. Each input accepts up to 150,000 characters and 20,000 normalized tokens.

### Stream an audio file with curl

Run this command from the directory containing `mau.wav`. On Windows PowerShell, use `curl.exe`.

```bash
curl -N -H "Content-Type: application/octet-stream" --data-binary "@mau.wav" http://127.0.0.1:8000/api/v1/asr/stream
```

Check each line for an `error` field. The server may encounter a decoding error after returning HTTP 200.

## Repository layout

| Path | Responsibility |
| --- | --- |
| [Frontend](web/frontend/README.md) and [React source](web/frontend/src) | Recording controls, text import, history, and error reports |
| [main.py](web/backend/main.py) | FastAPI setup, CORS, and API routes |
| [streaming.py](web/backend/streaming.py) | Live PCM input and streaming file responses |
| [asr_runtime.py](web/backend/asr_runtime.py) | Model loading, audio conversion, and segmentation |
| [vimd_beam.py](web/backend/vimd_beam.py) | CTC prefix beam search with language model scoring |
| [audio_analyzer.py](web/backend/audio_analyzer.py) | Normalization, alignment, metrics, and sentence-level analysis |
| [vietnamese_phoneme.py](web/backend/vietnamese_phoneme.py) | Vietnamese syllable analysis |
| [code](code) and [dataset](dataset) | Earlier experiments, CSV results, JSON statistics, and dictionary data |
| [tests](tests) | API, alignment, segmentation, and timestamp tests |
| [deploy](deploy) | Render deployment configuration and packaging tools |

## Development

### Backend tests

At the repository root, use the same Python environment in which you installed `requirements-asr.txt`. On Linux or macOS, activate the environment and replace `.\.venv\Scripts\python.exe` with `python`.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest tests -q
```

### Frontend checks

Start in a separate terminal at the repository root.

```bash
cd web/frontend
npm ci
npm run lint
npm run build
```

The build writes static files to `web/frontend/dist/`. Changes to segmentation or noise filtering should also pass the [Render regression tests](deploy/render/tests/test_segments.py).

<details>
<summary>Regenerate historical statistics from CSV files</summary>

Run these commands from the repository root with your Python environment active. Back up existing JSON reports first if you need to retain them.

```bash
python code/generate_sentence_analysis.py
python code/generate_error_statistics.py
```

These scripts summarize saved predictions. They do not train the model or reproduce the ViMD evaluation above.

</details>

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Microphone unavailable | Use HTTPS or localhost and allow microphone access in both the browser and operating system. |
| API responds but transcription fails | `/health` only checks the process. Call `POST /api/v1/asr/warmup` and inspect model loading logs. Verify connectivity or the local checkpoint directory. |
| Frontend cannot reach the API | Check port 8000 for direct development or 8001 for Compose. Verify `VITE_API_URL` and `CORS_ORIGINS`. |
| HTTP 413 | Check the request size and endpoint limits. Split large recordings or long text inputs into smaller parts. |
| MP3 or M4A decoding fails | Run `ffmpeg -version` in the environment that starts the backend. Check the file and restart the service. |
| SRT export is missing | Restore the original transcript or transcribe the recording again to recover matching timestamps. |

## Data, models, and references

- [ViMD paper, Dinh et al., EMNLP 2024](https://aclanthology.org/2024.emnlp-main.426/) · [Original dataset](https://huggingface.co/datasets/nguyendv02/ViMD_Dataset) · [Kaggle mirror](https://www.kaggle.com/datasets/tranbanhutk18hcm/dsp-vimd). ViMD uses the CC BY-NC-ND 4.0 license.
- [wav2vec 2.0, Baevski et al.](https://arxiv.org/abs/2006.11477) · [Vietnamese checkpoint by khanhld](https://huggingface.co/khanhld/wav2vec2-base-vietnamese-160h), licensed under CC BY-NC 4.0.
- [Common Voice, Ardila et al., LREC 2020](https://aclanthology.org/2020.lrec-1.520/).
- [Connectionist Temporal Classification, Graves et al.](https://doi.org/10.1145/1143844.1143891) · [Prefix beam search, Hannun et al.](https://arxiv.org/abs/1408.2873).

## Project information

| Field | Details |
| --- | --- |
| Project | Research and Development of a Wav2Vec2-Based System for Vietnamese Speech Recognition and Error Analysis |
| Student | Vũ Văn Đạt |
| Supervisor | Dr. Nguyễn Trịnh Đông |
| Course | Speech and Audio Processing |
| University | Thuyloi University |
| Year | 2026 |
