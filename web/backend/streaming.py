import json
import logging
import tempfile
from pathlib import Path

import anyio
import numpy as np
from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from asr_runtime import get_model, transcribe_parts, transcribe_samples

router = APIRouter(prefix="/api/v1/asr", tags=["ASR"])
MAX_BYTES = 512 * 1024**2


@router.post("/warmup")
def warmup():
    get_model("wav2vec2")
    return {"ready": True}


@router.post("/live")
async def live(request: Request, final: bool = False):
    pcm = bytearray()
    async for chunk in request.stream():
        if len(pcm) + len(chunk) > 12 * 32000:
            raise HTTPException(413, "Đoạn trực tiếp quá dài.")
        pcm.extend(chunk)
    if not pcm or len(pcm) % 2:
        raise HTTPException(400, "Cần PCM 16-bit mono 16 kHz.")
    samples = np.frombuffer(pcm, dtype="<i2").astype("float32") / 32768
    return {"raw": await run_in_threadpool(transcribe_samples, samples, not final)}


@router.post("/stream")
async def stream(request: Request):
    # The browser posts the file directly, without multipart buffering.
    with tempfile.NamedTemporaryFile(delete=False) as handle:
        path = Path(handle.name)
    try:
        size = 0
        async with await anyio.open_file(path, "wb") as output:
            async for chunk in request.stream():
                size += len(chunk)
                if size > MAX_BYTES:
                    raise HTTPException(413, "Tệp vượt quá 512 MB.")
                await output.write(chunk)
        if not size:
            raise HTTPException(400, "Tệp rỗng.")
    except BaseException:
        path.unlink(missing_ok=True)
        raise

    async def results():
        parts = transcribe_parts(path)
        try:
            while True:
                part = await run_in_threadpool(next, parts, None)
                if part is None:
                    break
                yield json.dumps(part) + "\n"
        except Exception as exc:
            logging.exception("Transcription failed")
            msg = str(exc) if isinstance(exc, ValueError) and str(exc).startswith("Thời lượng") else "Không xử lý được âm thanh. Hãy kiểm tra tệp hoặc máy chủ."
            yield json.dumps({"error": msg}) + "\n"
        finally:
            parts.close()
            path.unlink(missing_ok=True)

    return StreamingResponse(results(), media_type="application/x-ndjson",
                             headers={"X-Accel-Buffering": "no", "Cache-Control": "no-store"})
