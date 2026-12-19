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


import numpy as np
import onnxruntime as ort
from itertools import groupby
from vimd_beam import VietnameseBeam
from word_review import word_details


class Vocabulary:
    word_delimiter_token = "|"

    def __init__(self, decoder):
        self.pad_token_id = decoder.blank
        self.table = {v:k for k,v in decoder.tokens.items()}

    def get_vocab(self):
        return self.table


def get_model(model_key):
    with _model_lock:
        if model_key not in _model_cache:
            opts = ort.SessionOptions()
            opts.intra_op_num_threads = 1
            opts.inter_op_num_threads = 1
            opts.enable_cpu_mem_arena = False
            opts.enable_mem_pattern = False
            # Reserve memory for FFmpeg and long recordings on the 512 MB host.
            opts.add_session_config_entry("session.disable_prepacking", "1")
            session = ort.InferenceSession(str(VIMD_DIR/"speech.onnx"), opts,
                                            providers=["CPUExecutionProvider"])
            decoder = VietnameseBeam(VIMD_DIR)
            _model_cache[model_key] = (session,decoder,Vocabulary(decoder))
        return _model_cache[model_key]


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
        "-format_whitelist", "wav,mp3,flac,ogg,matroska,webm,mov,mp4,m4a,3gp,3g2,mj2,aac",
        "-threads", "1", "-i",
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
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, timeout=90,
            text=True,
            check=False
        )

        if completed.returncode != 0:
            raise RuntimeError(
                "FFmpeg khong the chuyen doi audio: "
                + ((completed.stderr or "").strip() or "unknown error")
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


def frame_levels(samples):
    frames = samples[:len(samples) // 320 * 320].reshape(-1, 320)
    return np.sqrt(np.mean(frames ** 2, axis=1))


def transcribe_samples(samples, preview=False, offset=0):
    # Check before normalization amplifies room noise. Require 40 ms of
    # activity anywhere in the clip, without trimming quiet word endings.
    if len(samples) < 1600 or np.count_nonzero(frame_levels(samples) >= .001) < 2:
        return {"raw":"","words":[]}
    with _inference_lock:
        session,decoder,vocab = get_model("wav2vec2")
        x = (samples-samples.mean()) / np.sqrt(samples.var()+np.float32(1e-7))
        logits = session.run(None, {"samples":x[None,:]})[0][0]
        if preview:
            chars = (decoder.tokens.get(i,"") for i,_ in groupby(logits.argmax(-1)))
            return {"raw":"".join(chars).replace("|"," ").strip(),"words":[]}
        probs = logits - np.logaddexp.reduce(logits,axis=1,keepdims=True)
        text = decoder.decode(probs,width=24)
        words = word_details(text,probs,vocab,decoder,len(samples)/TARGET_SAMPLE_RATE,offset)
        return {"raw":text,"words":words}


def segments(audio):
    """Choose cuts at pauses, keeping memory bounded even for hours of speech."""
    rate = TARGET_SAMPLE_RATE
    while audio.tell() < len(audio):
        start = audio.tell()
        samples = audio.read(6 * rate, dtype="float32")
        # Never turn trailing silence into another request when the rest fits.
        if audio.tell() == len(audio):
            yield samples, 1.0
            return
        levels = frame_levels(samples)
        if len(levels):
            threshold = min(.01, max(.001, np.percentile(levels, 90) * .045))
            silent = levels < threshold
            edges = np.diff(np.r_[0, silent, 0])
            for left, right in zip(np.where(edges == 1)[0], np.where(edges == -1)[0]):
                if right-left >= 28 and left >= 60 and len(samples)-right*320 > 0:
                    samples = samples[:(left+right)//2*320]
                    break
            else:
                quiet = np.convolve(levels[200:], np.ones(6), mode="valid")
                samples = samples[:(203+int(quiet.argmin()))*320]
        audio.seek(start + len(samples))
        yield samples, audio.tell()/len(audio)


def is_wave(path):
    with open(path, "rb") as f:
        header = f.read(12)
    return header[:4] == b"RIFF" and header[8:] == b"WAVE"


def transcribe_parts(path):
    import soundfile as sf
    # A native PCM WAV needs neither an FFmpeg process nor a second disk copy.
    try:
        info = sf.info(path) if is_wave(path) else None
        native = (info is not None and info.format == "WAV" and info.subtype == "PCM_16"
                  and info.samplerate == TARGET_SAMPLE_RATE and info.channels == 1)
    except (RuntimeError, ValueError):
        native = False
    wav = path if native else convert_to_wav_16k_mono(path)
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
        if not native:
            wav.unlink(missing_ok=True)
