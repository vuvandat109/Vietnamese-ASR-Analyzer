# -*- coding: utf-8 -*-

"""
asr_runtime.py

Nhan dang tieng Viet bang mot mo hinh Wav2Vec2 CTC.\nModel duoc lazy-load khi nhan audio moi.
"""

import os
import shutil
import subprocess
import tempfile
from pathlib import Path
from threading import Lock

# Phai dat truoc khi import transformers
os.environ.setdefault(
    "DISABLE_SAFETENSORS_CONVERSION",
    "1"
)

os.environ.setdefault("USE_TF", "0")
os.environ.setdefault("USE_FLAX", "0")

WAV2VEC2_MODEL_ID = "khanhld/wav2vec2-base-vietnamese-160h"
VIMD_DIR = Path(__file__).resolve().parents[2] / "models" / "vimd_epoch_3"
USE_VIMD = VIMD_DIR.is_dir()
USE_BEAM = USE_VIMD and (VIMD_DIR / "vimd_trigram.json.gz").is_file() and os.getenv("ASR_BEAM", "1") != "0"
TARGET_SAMPLE_RATE = 16000


# FFMPEG: uu tien PATH he thong, neu khong co thi thu duong dan user dang dung
KNOWN_FFMPEG_DIRS = [
    Path(__file__).resolve().parent,  # backend/ffmpeg.exe on user's computer
    Path(r"E:\ASR_Project\web\backend"),  # Existing legacy installation
    Path(r"E:\ffmpeg-2026-09-07-git-ecc7eb519e-essentials_build\bin"),
]

if shutil.which("ffmpeg") is None:
    for folder in KNOWN_FFMPEG_DIRS:
        if (folder / ("ffmpeg.exe" if os.name == "nt" else "ffmpeg")).is_file():
            os.environ["PATH"] = (
                str(folder)
                + os.pathsep
                + os.environ.get("PATH", "")
            )
            break


_model_cache = {}
_model_lock = Lock()


def _device():
    import torch
    return torch.device(
        "cuda"
        if torch.cuda.is_available()
        else "cpu"
    )


def _load_wav2vec2():
    from transformers import (
        AutoProcessor,
        AutoModelForCTC
    )

    source = VIMD_DIR if USE_VIMD else WAV2VEC2_MODEL_ID
    processor = AutoProcessor.from_pretrained(source, local_files_only=USE_VIMD)
    model = AutoModelForCTC.from_pretrained(
        source, use_safetensors=USE_VIMD, local_files_only=USE_VIMD
    )

    device = _device()

    model.to(
        device
    )

    model.eval()
    decoder = None
    if USE_BEAM:
        from vimd_beam import VietnameseBeam

        decoder = VietnameseBeam(VIMD_DIR)

    return {
        "processor": processor,
        "decoder": decoder,
        "model": model,
        "device": device
    }


def get_model(model_key: str):

    if model_key in _model_cache:
        return _model_cache[model_key]

    with _model_lock:

        if model_key in _model_cache:
            return _model_cache[model_key]

        print(
            f"[ASR] Loading model: {model_key}"
        )

        if model_key != "wav2vec2":
            raise ValueError(f"Unsupported model: {model_key}")
        loaded = _load_wav2vec2()

        _model_cache[model_key] = loaded

        print(
            f"[ASR] Model ready: {model_key}"
        )

        return loaded


def convert_to_wav_16k_mono(audio_path: Path) -> Path:
    """
    Chuyen audio upload (webm/ogg/mp3/m4a/...) sang WAV PCM 16 kHz mono.
    Wav2Vec2/librosa tren Windows co the khong doc truc tiep WebM tu MediaRecorder.
    """

    ffmpeg = shutil.which("ffmpeg")

    if not ffmpeg:
        raise RuntimeError(
            "Khong tim thay ffmpeg. Hay cai FFmpeg hoac them ffmpeg vao PATH."
        )

    fd, output_name = tempfile.mkstemp(
        suffix=".wav"
    )
    os.close(fd)

    output_path = Path(output_name)

    command = [
        ffmpeg,
        "-y",
        "-loglevel",
        "error",
        "-protocol_whitelist", "file,pipe",
        "-i",
        str(audio_path),
        "-vn", "-t", "14401",
        "-ac",
        "1",
        "-ar",
        str(TARGET_SAMPLE_RATE),
        "-c:a",
        "pcm_s16le",
        str(output_path),
    ]

    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            check=False
        )

        if completed.returncode != 0:
            raise RuntimeError(
                "FFmpeg khong the chuyen doi audio: "
                + (completed.stderr.strip() or "unknown error")
            )

        if (
            not output_path.exists()
            or output_path.stat().st_size == 0
        ):
            raise RuntimeError(
                "FFmpeg tao file WAV rong."
            )

        return output_path

    except Exception:
        try:
            output_path.unlink(
                missing_ok=True
            )
        except OSError:
            pass

        raise



_inference_lock = Lock()


def transcribe_samples(samples, preview=False, offset=0):
    from word_review import word_details
    import numpy as np
    import torch

    if len(samples) < 1600 or np.max(np.abs(samples)) < 0.001:
        return {"raw": "", "words": []}
    with _inference_lock, torch.inference_mode():
        bundle = get_model("wav2vec2")
        processor = bundle["processor"]
        inputs = processor(samples, sampling_rate=TARGET_SAMPLE_RATE, return_tensors="pt")
        logits = bundle["model"](**inputs.to(bundle["device"])).logits
        if preview:
            return {"raw": processor.batch_decode(logits.argmax(-1).cpu())[0].strip(), "words": []}
        probs = logits[0].float().log_softmax(-1).cpu().numpy()
        lm = bundle["decoder"]
        text = lm.decode(probs) if lm else processor.batch_decode(logits.argmax(-1).cpu())[0]
        text = " ".join(text.split())
        return {"raw": text, "words": word_details(text, probs, processor.tokenizer, lm,
                len(samples) / TARGET_SAMPLE_RATE, offset)}


def segments(audio):
    """Choose cuts at pauses, keeping memory bounded even for hours of speech."""
    import numpy as np

    rate = TARGET_SAMPLE_RATE
    while audio.tell() < len(audio):
        start = audio.tell()
        samples = audio.read(18 * rate, dtype="float32")
        frames = samples[:len(samples)//320*320].reshape(-1, 320)
        levels = np.sqrt(np.mean(frames**2, axis=1))
        if len(levels):
            threshold = min(.01, max(.001, np.percentile(levels, 90) * .045))
            silent = levels < threshold
            edges = np.diff(np.r_[0, silent, 0])
            for left, right in zip(np.where(edges == 1)[0], np.where(edges == -1)[0]):
                if right-left >= 28 and left >= 60 and len(samples)-right*320 > 0:
                    samples = samples[:(left+right)//2*320]
                    break
            else:
                if audio.tell() < len(audio):
                    quiet = np.convolve(levels[700:], np.ones(6), mode="valid")
                    samples = samples[:(703+int(quiet.argmin()))*320]
        audio.seek(start + len(samples))
        yield samples, audio.tell()/len(audio)


def transcribe_parts(path):
    import soundfile as sf
    wav = convert_to_wav_16k_mono(path)
    try:
        with sf.SoundFile(wav) as audio:
            if len(audio) > TARGET_SAMPLE_RATE * 14400:
                raise ValueError("Thời lượng tối đa là 4 giờ.")
            if not len(audio):
                raise ValueError("Tệp không có âm thanh.")
            for samples, fraction in segments(audio):
                offset = (audio.tell() - len(samples)) / TARGET_SAMPLE_RATE
                yield {**transcribe_samples(samples, offset=offset), "progress": fraction}
    finally:
        wav.unlink(missing_ok=True)


def transcribe_wav2vec2(audio_path: Path) -> str:
    return " ".join(p["raw"] for p in transcribe_parts(audio_path) if p["raw"])


def transcribe_audio(
    audio_path: Path,
    model_key: str
) -> str:

    if model_key == "wav2vec2":
        return transcribe_wav2vec2(
            audio_path
        )

    raise ValueError(
        f"Unsupported model: {model_key}"
    )


def loaded_models():

    return sorted(
        _model_cache.keys()
    )
