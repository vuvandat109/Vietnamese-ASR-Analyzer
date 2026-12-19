from pathlib import Path
from fastapi import FastAPI, Form, HTTPException
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse
from audio_analyzer import compare_document, normalize_sentence
from streaming import router

app = FastAPI(docs_url=None,redoc_url=None,openapi_url=None)
app.include_router(router)


class Admission:
    """Bound concurrent uploads and reject unexpected content lengths."""
    def __init__(self, app):
        self.app = app
        self.active = 0

    async def __call__(self,scope,receive,send):
        if scope["type"] != "http" or scope["method"] != "POST":
            return await self.app(scope,receive,send)
        length = dict(scope["headers"]).get(b"content-length", b"")
        maximum = 50*1024**2 if scope["path"] == "/api/v1/asr/stream" else 2*1024**2
        if not length.isdigit() or int(length)>maximum:
            return await JSONResponse({"detail":"Kích thước yêu cầu không hợp lệ."},413)(scope,receive,send)
        if self.active >= 2:
            return await JSONResponse({"detail":"Máy chủ đang bận, vui lòng thử lại sau."},429)(scope,receive,send)
        self.active += 1
        try:
            await self.app(scope,receive,send)
        finally:
            self.active -= 1

app.add_middleware(Admission)


@app.get("/health")
def health():
    return {"status":"ok"}


@app.post("/api/v1/asr/compare", tags=["ASR"])
def compare_text(reference: str = Form(...), prediction: str = Form(...)):
    ref = normalize_sentence(reference)
    hyp = normalize_sentence(prediction)
    if not ref or not hyp:
        raise HTTPException(400, "Cả hai văn bản cần có nội dung ngoài dấu câu.")
    if max(len(reference), len(prediction)) > 150000 or max(len(ref.split()), len(hyp.split())) > 20000:
        raise HTTPException(413, "Mỗi ô hỗ trợ tối đa 20.000 từ và 150.000 ký tự. Hãy chia văn bản thành các phần nhỏ hơn.")
    return compare_document(reference, prediction)


app.mount("/",StaticFiles(directory=Path(__file__).resolve().parents[1]/"frontend/dist",html=True),name="frontend")
