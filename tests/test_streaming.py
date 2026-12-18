import io
import json
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from fastapi import FastAPI
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "web/backend"))
import streaming
from asr_runtime import segments

app = FastAPI()
app.include_router(streaming.router)
client = TestClient(app)


def test_chunk_boundaries():
    samples = np.ones(16000 * 48, dtype="float32") * .25
    samples[64000:80000] = 0
    wav = io.BytesIO()
    sf.write(wav, samples, 16000, format="WAV")
    wav.seek(0)
    with sf.SoundFile(wav) as audio:
        parts = list(segments(audio))
    assert 64000 < len(parts[0][0]) < 80000
    assert max(len(s) for s, _ in parts) <= 18 * 16000
    assert parts[-1][1] == 1
    np.testing.assert_array_equal(np.concatenate([s for s, _ in parts]), samples)


def test_live(monkeypatch):
    monkeypatch.setattr(streaming, "transcribe_samples", lambda s, preview: {"raw": "draft" if preview else "done", "words": []})
    url = "/api/v1/asr/live"
    assert client.post(url, content=b"x").status_code == 400
    assert client.post(url, content=bytes(400000)).status_code == 413
    assert client.post(url, content=bytes(32000)).json()["raw"] == "draft"
    assert client.post(url+"?final=true", content=bytes(32000)).json()["raw"] == "done"


def test_stream(monkeypatch):
    paths = []
    def parts(path):
        paths.append(path)
        assert path.read_bytes() == b"audio"
        yield {"raw": "xin", "progress": .5}
        yield {"raw": "chào", "progress": 1}
    monkeypatch.setattr(streaming, "transcribe_parts", parts)
    url = "/api/v1/asr/stream"
    assert client.post(url, content=b"").status_code == 400
    result = client.post(url, content=b"audio")
    assert [json.loads(line)["raw"] for line in result.iter_lines()] == ["xin", "chào"]
    assert not paths[0].exists()
