import { transcribeFile } from './speech'
import { useRef, useState } from 'react'
import {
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
const types = {
  substitution: 'Sai từ',
  extra_word: 'Thừa từ',
  missing_word: 'Thiếu từ',
  merge_word: 'Gộp từ',
  split_word: 'Tách từ',
}
const labels = {
  initial_consonant_error: 'Âm đầu',
  final_consonant_error: 'Âm cuối',
  nucleus_error: 'Âm chính',
  tone_error: 'Thanh điệu',
}
const percent = (value) =>
  (value * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%'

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

function Report({ data }) {
  const mistakes = data.word_analysis.filter((w) => w.type !== 'equal')
  return (
    <div className="report">
      <div className="metrics">
        <span>
          Tỷ lệ lỗi từ (WER) <b>{percent(data.wer)}</b>
        </span>
        <span>
          Tỷ lệ lỗi ký tự (CER) <b>{percent(data.cer)}</b>
        </span>
      </div>
      {mistakes.length ? (
        <>
          <h3>Đối chiếu từng từ</h3>
          <p className="diff">
            {data.word_analysis.map((w, i) => (
              <span className={w.type} key={i}>
                {w.type === 'equal' ? (
                  w.reference
                ) : (
                  <>
                    {w.prediction && <del>{w.prediction}</del>}{' '}
                    {w.reference && <ins>{w.reference}</ins>}
                  </>
                )}{' '}
              </span>
            ))}
          </p>
          <small>Gạch đỏ là phần cần bỏ. Màu xanh là từ chuẩn cần thêm.</small>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>Bản chép</th>
                  <th>Văn bản chuẩn</th>
                  <th>Loại lỗi</th>
                  <th>Thành phần khác nhau</th>
                </tr>
              </thead>
              <tbody>
                {mistakes.map((w, i) => (
                  <tr key={i}>
                    <td>{w.prediction || '—'}</td>
                    <td>{w.reference || '—'}</td>
                    <td>{types[w.type]}</td>
                    <td>
                      {w.errors
                        .map((e) => labels[e])
                        .filter(Boolean)
                        .join(', ') || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <p>Hai văn bản khớp sau khi chuẩn hóa.</p>
      )}
    </div>
  )
}

export default function App() {
  const [text, setText] = useState('')
  const [original, setOriginal] = useState(null)
  const [reference, setReference] = useState('')
  const [report, setReport] = useState(null)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [recording, setRecording] = useState(false)
  const [hasFile, setHasFile] = useState(false)
  const [session, setSession] = useState(0)
  const [copied, setCopied] = useState(false)
  const help = useRef(null)
  const menu = useRef(null)
  const result = useRef(null)
  const copyTimer = useRef()
  const controller = useRef(null)
  const editor = useRef(null)
  const [progress, setProgress] = useState(null)
  function preview(value) {
    setText(value)
    setOriginal(value)
    setCopied(false)
    setReport(null)
    requestAnimationFrame(() => {
      const el = editor.current
      if (el) el.scrollTop = el.scrollHeight
    })
  }
  const busy = !!status
  const empty = !text.trim()
  function edit(value) {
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
    setHasFile(false)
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
    setStatus(file ? 'transcribe' : 'compare')
    try {
      if (file) {
        controller.current = new AbortController()
        setProgress(0)
        const output = await transcribeFile(
          api,
          file,
          controller.current.signal,
          (value, fraction) => {
            setProgress(Math.floor(fraction * 100))
            if (value) preview(value)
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
            block: 'nearest',
          }),
        )
      }
    } catch (err) {
      setError(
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
            onFile={setHasFile}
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
                    pdf: 'In / Lưu PDF',
                  }).map(([type, label]) => (
                    <button
                      key={type}
                      onClick={() => {
                        menu.current.open = false
                        downloadText(text, type)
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
                  onClick={() => edit(original)}
                >
                  <RotateCcw />
                  Khôi phục bản gốc
                </button>
              )}
            </div>
          </section>
        </div>
        <section className="panel compare">
          <h2>
            <TextSearch />
            Phân tích lỗi
          </h2>
          <p>Nhập lời nói chính xác để đối chiếu với bản chép hiện tại.</p>
          <textarea
            aria-label="Văn bản chuẩn"
            readOnly={busy}
            value={reference}
            onChange={(e) => {
              setReference(e.target.value)
              setReport(null)
              setError('')
            }}
            placeholder="Nhập hoặc dán văn bản chuẩn…"
          />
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
          Sửa bản chép trực tiếp. Dùng Xuất tệp để lưu Word, TXT hoặc chọn Lưu
          dưới dạng PDF trong hộp thoại in.
        </p>
        <p>
          Để kiểm tra mô hình, giữ bản chép gốc và nhập đúng lời người nói vào ô
          văn bản chuẩn. Bạn cũng có thể dán hai đoạn văn để đối chiếu.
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
