import { liveSpeech } from './speech'
import { useEffect, useRef, useState } from 'react'
import {
  Mic,
  UploadCloud,
  Pause,
  Play,
  Square,
  Trash2,
  AudioLines,
  LoaderCircle,
  ArrowRight,
} from 'lucide-react'

function Wave({ stream }) {
  const canvas = useRef(null)
  useEffect(() => {
    const ctx = canvas.current.getContext('2d')
    const audio = stream && window.AudioContext ? new AudioContext() : null
    const analyser = audio?.createAnalyser()
    if (audio) {
      audio.createMediaStreamSource(stream).connect(analyser)
      audio.resume().catch(() => {})
    }
    const data = new Uint8Array(1024)
    const color = ctx.createLinearGradient(0, 0, 800, 0)
    ;['#bdebe2', '#29c3ad', '#008879', '#24baa8', '#bdebe2'].forEach((v, i) =>
      color.addColorStop(i / 4, v),
    )
    let frame
    function draw() {
      ctx.clearRect(0, 0, 800, 190)
      ctx.fillStyle = color
      analyser?.getByteTimeDomainData(data)
      for (let i = 0; i < 100; i++) {
        const envelope = Math.sin((i * Math.PI) / 100) ** 1.3
        const shape = Math.abs(
          Math.sin(i * 0.18) * Math.cos(i * 0.061) * Math.sin(i * 1.91),
        )
        const level = analyser
          ? Math.abs(data[i * 9] - 128) / 50
          : envelope * (0.15 + shape)
        const h = 7 + Math.min(169, level * 156)
        ctx.beginPath()
        ctx.roundRect(i * 8 + 1, 95 - h / 2, 5, h, 3)
        ctx.fill()
      }
      if (audio) frame = requestAnimationFrame(draw)
    }
    draw()
    return () => {
      cancelAnimationFrame(frame)
      audio?.close()
    }
  }, [stream])
  return <canvas width="800" height="190" ref={canvas} aria-hidden="true" />
}

export default function AudioInput({
  busy,
  onFile,
  onStarted,
  playerRef,
  initialFile,
  onSubmit,
  onError,
  onRecording,
  api,
  onLive,
  canStart,
  progress,
  onCancel,
}) {
  const [mode, setMode] = useState(initialFile ? 'upload' : 'record')
  const [stream, setStream] = useState(null)
  const [paused, setPaused] = useState(false)
  const [seconds, setSeconds] = useState(0)
  const [file, setFile] = useState(initialFile)

  const [asking, setAsking] = useState(false)
  const [drag, setDrag] = useState(false)
  const live = useRef(null)
  const [finishing, setFinishing] = useState(false)
  const recorder = useRef(null)
  const picker = useRef(null)
  const alive = useRef(true)
  useEffect(() => {
    alive.current = true
    const warmup = setTimeout(() => {
      fetch(api + '/api/v1/asr/warmup', { method: 'POST' }).catch(() => {})
    }, 400)
    return () => {
      clearTimeout(warmup)
      alive.current = false
      live.current?.close(true)
      recorder.current?.stream.getTracks().forEach((t) => t.stop())
    }
  }, [api])
  useEffect(() => {
    if (!stream || paused) return
    const timer = setInterval(() => setSeconds((n) => n + 1), 1000)
    return () => clearInterval(timer)
  }, [stream, paused])
  useEffect(() => {
    if (!file) return
    const src = URL.createObjectURL(file)
    const el = playerRef.current
    el.src = src
    return () => {
      el.pause()
      URL.revokeObjectURL(src)
    }
  }, [file, playerRef])

  function select(next, recorded = false) {
    if (busy || !next) return
    if (
      !/\.(wav|mp3|m4a|ogg|webm|aac|mp4|flac)$/i.test(next.name) ||
      !next.size ||
      next.size > 512 * 1024 ** 2
    ) {
      onError(
        'Hãy chọn tệp âm thanh hoặc MP4 hợp lệ, dung lượng tối đa 512 MB · 4 giờ.',
      )
      return
    }
    onError('')
    if (!onFile(next, recorded)) return
    setFile(next)
  }

  async function start() {
    if (!canStart()) return
    onError('')
    setAsking(true)
    onRecording(true)
    let mic
    try {
      mic = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!alive.current) {
        mic.getTracks().forEach((t) => t.stop())
        return
      }
      const rec = new MediaRecorder(mic)
      recorder.current = rec
      const fallback = () =>
        onError(
          'Chép trực tiếp bị gián đoạn. Khi dừng, hãy nhấn Nhận dạng lại để xử lý cả bản ghi.',
        )
      try {
        live.current = await liveSpeech(api, rec, onLive, fallback)
      } catch {
        fallback()
      }
      if (!alive.current) {
        live.current?.close(true)
        mic.getTracks().forEach((t) => t.stop())
        return
      }
      const chunks = []
      let bytes = 0
      rec.ondataavailable = (e) => {
        chunks.push(e.data)
        bytes += e.data.size
        if (bytes > 511 * 1024 ** 2 && rec.state !== 'inactive') rec.stop()
      }
      rec.onstop = async () => {
        mic.getTracks().forEach((t) => t.stop())
        if (!alive.current) return
        setFinishing(true)
        setPaused(true)
        await live.current?.close()
        live.current = null
        if (!alive.current) return
        setFinishing(false)
        const ext = rec.mimeType.includes('mp4')
          ? 'm4a'
          : rec.mimeType.includes('ogg')
            ? 'ogg'
            : 'webm'
        setStream(null)
        setPaused(false)
        onRecording(false)
        select(new File(chunks, 'Ban-ghi.' + ext, { type: rec.mimeType }), true)
      }
      rec.start(1000)
      onStarted()
      setStream(mic)
      setSeconds(0)
    } catch {
      live.current?.close(true)
      live.current = null
      mic?.getTracks().forEach((t) => t.stop())
      onRecording(false)
      onError(
        'Không mở được mic. Hãy kiểm tra quyền dùng micro hoặc tải file âm thanh.',
      )
    } finally {
      setAsking(false)
    }
  }

  function toggle() {
    if (paused) recorder.current.resume()
    else {
      recorder.current.pause()
      live.current?.pause()
    }
    setPaused(!paused)
  }

  return (
    <section className="panel input">
      <div className="switch">
        <button
          disabled={!!stream || asking || busy || !!file}
          aria-pressed={mode === 'record'}
          onClick={() => setMode('record')}
        >
          <Mic />
          Ghi âm
        </button>
        <button
          disabled={!!stream || asking || busy || !!file}
          aria-pressed={mode === 'upload'}
          onClick={() => setMode('upload')}
        >
          <UploadCloud />
          Tải tệp
        </button>
      </div>
      {file ? (
        <div className="preview">
          <div className="row">
            <AudioLines />
            <b>{file.name}</b>
            <button
              title="Bỏ tệp"
              disabled={busy}
              onClick={() => {
                if (!onFile(null)) return
                setFile(null)

                setSeconds(0)
              }}
            >
              <Trash2 />
            </button>
          </div>
          <audio controls ref={playerRef} preload="metadata" />
          {progress !== null && (
            <div className="progress" role="status">
              <progress max="100" value={progress} />
              {progress ? progress + '%' : 'Đang chuẩn bị…'}
            </div>
          )}
          <button
            className="primary"
            disabled={busy && progress === null}
            onClick={() => (progress !== null ? onCancel() : onSubmit(file))}
          >
            {busy ? (
              <>
                <LoaderCircle className="spin" />
                {progress !== null ? 'Dừng xử lý' : 'Đang phân tích…'}
              </>
            ) : (
              <>
                {mode === 'record' ? 'Nhận dạng lại' : 'Nhận dạng giọng nói'}
                <ArrowRight />
              </>
            )}
          </button>
        </div>
      ) : mode === 'upload' ? (
        <button
          className={'drop ' + (drag ? 'drag' : '')}
          onClick={() => picker.current.click()}
          onDragOver={(e) => {
            e.preventDefault()
            setDrag(true)
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault()
            setDrag(false)
            select(e.dataTransfer.files[0])
          }}
        >
          <UploadCloud />
          <b>Kéo thả hoặc chọn tệp</b>
          <small>
            MP3, WAV, M4A, FLAC, OGG, AAC, WebM, MP4
            <br />
            Tối đa 512 MB · 4 giờ
          </small>
        </button>
      ) : (
        <div className="rec">
          <div className="timer">
            {[Math.floor(seconds / 60), seconds % 60]
              .map((n) => String(n).padStart(2, '0'))
              .join(':')}
          </div>
          <Wave stream={paused ? null : stream} />
          <small className="liveLabel">
            {finishing
              ? 'Đang hoàn tất bản chép…'
              : paused
                ? 'Đã tạm dừng'
                : stream
                  ? '● Đang chép trực tiếp'
                  : 'Chép trực tiếp khi bạn nói'}
          </small>
          <div className="buttons">
            {stream ? (
              <>
                <button
                  className="outline"
                  disabled={finishing}
                  onClick={toggle}
                >
                  {paused ? (
                    <>
                      <Play />
                      Tiếp tục
                    </>
                  ) : (
                    <>
                      <Pause />
                      Tạm dừng
                    </>
                  )}
                </button>
                <button
                  className="stop"
                  disabled={finishing}
                  onClick={() => recorder.current.stop()}
                >
                  <Square fill="currentColor" />
                  Dừng
                </button>
              </>
            ) : (
              <button
                className="primary"
                onClick={start}
                disabled={asking || busy}
              >
                <Mic />
                {asking ? 'Đang xin quyền…' : 'Bắt đầu ghi âm'}
              </button>
            )}
          </div>
        </div>
      )}
      <input
        hidden
        ref={picker}
        type="file"
        accept=".wav,.mp3,.m4a,.ogg,.webm,.aac,.flac,.mp4"
        onChange={(e) => {
          select(e.target.files[0])
          e.target.value = ''
        }}
      />
    </section>
  )
}
