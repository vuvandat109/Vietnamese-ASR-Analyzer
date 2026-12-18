import { readReference } from './referenceFile'
import Report from './Report'
import Library from './Library'
import { subtitles } from './subtitles'
import { transcribeFile } from './speech'
import { useRef, useState } from 'react'
import {
  FileUp,
  AudioLines,
  CircleHelp,
  RotateCcw,
  Plus,
  FileText,
  Copy,
  Download,
  ChevronDown,
  ScanText,
  Check,
  X,
  TextSearch,
  ArrowRight,
  LoaderCircle,
} from 'lucide-react'
import AudioInput from './AudioInput'
import { downloadText } from './downloadText'
import './App.css'

const api =
  import.meta.env.VITE_API_URL ||
  (import.meta.env.DEV ? 'http://127.0.0.1:8000' : location.origin)
async function post(route, body) {
  const res = await fetch(api + '/api/v1/asr/' + route, {
    method: 'POST',
    body,
  })
  const data = await res.json()
  if (!res.ok)
    throw new Error(
      typeof data.detail === 'string'
        ? data.detail
        : 'Vui lòng kiểm tra lại nội dung đầu vào.',
    )
  return data
}

export default function App() {
  const [text, setText] = useState('')
  const [original, setOriginal] = useState(null)
  const [reference, setReference] = useState('')
  const picker = useRef(null)
  const notice = useRef(null)
  function showCompareError(message) {
    setCompareError(message)
    requestAnimationFrame(() =>
      notice.current?.scrollIntoView({ block: 'nearest' }),
    )
  }
  const [importing, setImporting] = useState(false)
  const [compareError, setCompareError] = useState('')
  const [report, setReport] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [file, setFile] = useState(null)
  const hasFile = !!file
  const [words, setWords] = useState([])
  const playerRef = useRef(null)
  const mapped =
    words.length > 0 &&
    !recording &&
    !status &&
    words.map((w) => w.corrected || w.text).join(' ') === text
  function restore(item) {
    if (
      (text || file || reference) &&
      !confirm('Mở phiên đã lưu và thay nội dung hiện tại?')
    )
      return false
    setFile(item.file)
    setWords(item.words)
    setReference(item.reference)
    setOriginal(item.original)
    edit(item.text)
    setSession((n) => n + 1)
    return true
  }
  const [session, setSession] = useState(0)
  const [copied, setCopied] = useState(false)
  const help = useRef(null)
  const menu = useRef(null)
  const result = useRef(null)
  const copyTimer = useRef()
  const controller = useRef(null)
  const editor = useRef(null)
  const [progress, setProgress] = useState(null)
  function preview(value, aligned = []) {
    setWords(aligned)
    setText(value)
    setOriginal(value)
    setCopied(false)
    setReport(null)
    requestAnimationFrame(() => {
      const el = editor.current
      if (el) el.scrollTop = el.scrollHeight
    })
  }
  const busy = !!status || importing
  function clearTranscript() {
    edit('')
    setOriginal(null)
    setWords([])
  }
  function changeAudio(next, recorded = false) {
    if (!recorded) {
      if (
        text.trim() &&
        !confirm(
          next
            ? 'Xóa bản chép hiện tại để chọn tệp mới?'
            : 'Bỏ tệp và xóa bản chép hiện tại?',
        )
      )
        return false
      clearTranscript()
    }
    setFile(next)
    return true
  }
  function changeReference(value) {
    setReference(value)
    setReport(null)
    setError('')
    setCompareError('')
  }
  async function importFile(event) {
    const input = event.target
    const doc = input.files[0]
    input.value = ''
    if (!doc) return
    setImporting(true)
    try {
      const value = await readReference(doc)
      if (
        !reference.trim() ||
        confirm('Thay văn bản chuẩn hiện tại bằng nội dung tệp?')
      )
        changeReference(value)
    } catch (err) {
      showCompareError(err.message)
    } finally {
      setImporting(false)
    }
  }
  const empty = !text.trim()
  function edit(value) {
    setCompareError('')
    setText(value)
    setReport(null)
    setCopied(false)
    setError('')
  }
  function reset() {
    if (
      (text || reference || hasFile) &&
      !confirm('Xóa nội dung và tệp của phiên hiện tại?')
    )
      return
    edit('')
    setReference('')
    setOriginal(null)
    setFile(null)
    setWords([])
    setSession(session + 1)
    menu.current.open = false
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2000)
    } catch {
      setError('Không truy cập được bộ nhớ tạm. Chọn văn bản và nhấn Ctrl + C.')
    }
  }
  async function run(file) {
    if (file && !empty && !confirm('Thay bản chép hiện tại bằng kết quả mới?'))
      return
    const body = new FormData()
    setError('')
    setCompareError('')
    setStatus(file ? 'transcribe' : 'compare')
    try {
      if (file) {
        controller.current = new AbortController()
        setProgress(0)
        const output = await transcribeFile(
          api,
          file,
          controller.current.signal,
          (value, fraction, aligned) => {
            setProgress(Math.floor(fraction * 100))
            if (value) preview(value, aligned)
          },
        )
        if (!output)
          setError(
            'Chưa nhận được lời nói. Hãy nghe lại và thử ghi gần micro hơn.',
          )
      } else {
        body.append('reference', reference)
        body.append('prediction', text)
        setReport(await post('compare', body))
        requestAnimationFrame(() =>
          result.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          }),
        )
      }
    } catch (err) {
      const showError = file ? setError : showCompareError
      showError(
        err.name === 'AbortError'
          ? 'Đã dừng xử lý. Nội dung đang hiển thị được giữ lại.'
          : err instanceof TypeError
            ? 'Không kết nối được máy chủ nhận dạng. Hãy kiểm tra backend và thử lại.'
            : err.message,
      )
    } finally {
      setProgress(null)
      setStatus('')
    }
  }
  return (
    <>
      <header>
        <div className="wrap row">
          <div className="brand">
            <i>
              <AudioLines />
            </i>
            Viet<span>Voice</span>
          </div>
          <Library
            disabled={busy || recording}
            snapshot={{ text, original, reference, file, words }}
            restore={restore}
            onError={setError}
          />
          <button className="help" onClick={() => help.current.showModal()}>
            <CircleHelp />
            Hướng dẫn
          </button>
        </div>
      </header>
      <main className="wrap">
        <div className="intro row">
          <div>
            <h1>Nhận dạng giọng nói</h1>
            <p>
              Chuyển lời nói tiếng Việt thành văn bản và kiểm tra lỗi nhận dạng.
            </p>
          </div>
          <button
            className="outline"
            aria-label="Phiên mới"
            disabled={busy || recording}
            onClick={reset}
          >
            <Plus />
            Phiên mới
          </button>
        </div>
        {error && (
          <div role="alert">
            {error}
            <button aria-label="Đóng thông báo" onClick={() => setError('')}>
              <X />
            </button>
          </div>
        )}
        <div className="studio">
          <AudioInput
            key={session}
            api={api}
            onLive={preview}
            progress={progress}
            onCancel={() => controller.current?.abort()}
            canStart={() =>
              empty ||
              confirm('Thay bản chép hiện tại khi nhận được lời nói mới?')
            }
            playerRef={playerRef}
            initialFile={file}
            onFile={changeAudio}
            onStarted={clearTranscript}
            onSubmit={run}
            busy={busy}
            onError={setError}
            onRecording={setRecording}
          />
          <section className="panel editor">
            <div className="row tools">
              <h2>
                <FileText />
                Bản chép
              </h2>
              <button aria-label="Sao chép" disabled={empty} onClick={copy}>
                {copied ? <Check /> : <Copy />}
                {copied ? 'Đã chép' : 'Sao chép'}
              </button>
              <details
                ref={menu}
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    e.currentTarget.open = false
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') menu.current.open = false
                }}
              >
                <summary
                  aria-label="Xuất tệp"
                  aria-disabled={empty}
                  onClick={(e) => {
                    if (empty) e.preventDefault()
                  }}
                >
                  <Download />
                  Xuất tệp
                  <ChevronDown />
                </summary>
                <div className="menu">
                  {Object.entries({
                    docx: 'Word (.docx)',
                    txt: 'Văn bản (.txt)',
                    ...(mapped ? { srt: 'Phụ đề (.srt)' } : {}),
                    pdf: 'In / Lưu PDF',
                  }).map(([type, label]) => (
                    <button
                      key={type}
                      onClick={() => {
                        menu.current.open = false
                        if (type === 'srt') subtitles(words)
                        else downloadText(text, type)
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </details>
            </div>
            <textarea
              aria-label="Bản chép"
              ref={editor}
              readOnly={busy || recording}
              value={text}
              onChange={(e) => edit(e.target.value)}
              placeholder={
                recording
                  ? 'Đang nghe… Chữ sẽ hiện dần khi bạn nói. Lần đầu có thể mất vài giây để tải mô hình.'
                  : progress !== null
                    ? 'Đang xử lý âm thanh…'
                    : 'Kết quả nhận dạng sẽ hiện ở đây. Bạn cũng có thể nhập hoặc dán văn bản để kiểm tra lỗi.'
              }
            />
            <div className="editorFoot row">
              <small>
                {empty ? 0 : text.trim().split(/\s+/).length} từ ·
                {Array.from(text).length} ký tự
              </small>
              {original !== null && text !== original && (
                <button
                  disabled={busy || recording}
                  onClick={() => {
                    setWords(words.map((w) => ({ ...w, corrected: null })))
                    edit(original)
                  }}
                >
                  <RotateCcw />
                  Khôi phục bản gốc
                </button>
              )}
            </div>
          </section>
        </div>
        <section className="panel compare">
          <div className="referenceHead row">
            <h2>
              <TextSearch />
              Phân tích lỗi
            </h2>
            <button
              className="outline"
              disabled={busy || recording}
              onClick={() => picker.current.click()}
            >
              <FileUp />
              {importing ? 'Đang đọc…' : 'Nhập Word / TXT'}
            </button>
            <input
              hidden
              type="file"
              accept=".docx,.txt"
              aria-label="Chọn văn bản chuẩn"
              ref={picker}
              onChange={importFile}
            />
          </div>
          <p>
            Nhập lời nói chuẩn hoặc chọn tệp .docx, .txt (tối đa 10 MB). Dùng
            dấu chấm, chấm hỏi, chấm than hoặc xuống dòng để tách câu.
          </p>
          <textarea
            aria-label="Văn bản chuẩn"
            readOnly={busy}
            value={reference}
            onChange={(e) => changeReference(e.target.value)}
            placeholder="Nhập hoặc dán văn bản chuẩn…"
          />
          <small className="referenceCount">
            {reference.trim()
              ? reference.trim().split(/\s+/).length.toLocaleString('vi-VN')
              : 0}{' '}
            từ chuẩn · Tối đa 20.000 từ và 150.000 ký tự mỗi ô
          </small>
          {compareError && (
            <div role="alert" ref={notice}>
              {compareError}
              <button
                aria-label="Đóng lỗi đối chiếu"
                onClick={() => setCompareError('')}
              >
                <X />
              </button>
            </div>
          )}
          <div className="row compareFoot">
            <small>
              {original !== null && text !== original
                ? 'Đang dùng bản đã chỉnh sửa'
                : 'Bỏ qua chữ hoa và dấu câu'}
            </small>
            <button
              className="primary"
              disabled={empty || !reference.trim() || busy || recording}
              onClick={() => run(null)}
            >
              {status === 'compare' ? (
                <LoaderCircle className="spin" />
              ) : (
                <ScanText />
              )}
              Phân tích lỗi
              <ArrowRight />
            </button>
          </div>
          <div ref={result} aria-live="polite">
            {report && <Report data={report} />}
          </div>
        </section>
      </main>
      <dialog ref={help}>
        <div className="row">
          <h2>Hướng dẫn sử dụng</h2>
          <button aria-label="Đóng" onClick={() => help.current.close()}>
            <X />
          </button>
        </div>
        <p>
          Nhấn Bắt đầu ghi âm và cấp quyền micro. Chữ hiện dần và có thể thay
          đổi khi bạn ngắt lời. Nhấn Dừng để hoàn tất. Chọn Nhận dạng lại để xử
          lý lại toàn bộ bản ghi.
        </p>
        <p>
          Với tệp dài, chọn Tải tệp rồi Nhận dạng giọng nói (tối đa 512 MB và 4
          giờ). Giữ trang mở trong khi xử lý.
        </p>
        <p>
          Sau khi nhận dạng, bạn có thể sửa trực tiếp trong ô Bản chép hoặc khôi
          phục bản gốc.
        </p>
        <p>
          Chọn Lưu trên máy để lưu cả tệp trong trình duyệt. Xuất SRT khi bản
          chép còn khớp với mốc thời gian. Dùng Xuất tệp để lưu Word, TXT hoặc
          chọn Lưu dưới dạng PDF trong hộp thoại in.
        </p>
        <p>
          Để kiểm tra mô hình, giữ bản chép gốc và nhập đúng lời người nói vào ô
          văn bản chuẩn. Có thể nhập Word (.docx) hoặc TXT. Bản chép được căn
          theo câu chuẩn kể cả khi không có dấu câu. Từ thừa ở giữa hai câu được
          tính vào câu trước.
        </p>
        <p>
          WER đo lỗi theo từ cách nhau bởi khoảng trắng. CER đo lỗi theo ký tự.
          Tỷ lệ càng thấp, bản chép càng gần văn bản chuẩn.
        </p>
      </dialog>
      <article className="print">{text}</article>
    </>
  )
}
