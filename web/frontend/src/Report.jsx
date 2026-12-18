import { useState, useMemo } from 'react'
import { Download } from 'lucide-react'
const types = {
  substitution: 'Sai từ',
  missing_word: 'Thiếu từ',
  extra_word: 'Thừa từ',
  merge_word: 'Gộp từ',
  split_word: 'Tách từ',
}
const parts = {
  initial: 'Âm đầu',
  nucleus: 'Âm chính',
  final: 'Âm cuối',
  tone: 'Thanh điệu',
}
const percent = (x) =>
  (x * 100).toLocaleString('vi-VN', { maximumFractionDigits: 2 }) + '%'
const count = (s) => (s ? s.split(' ').length : 0)
const headers = [
  'Vị trí trong bản chuẩn',
  'Bản chép',
  'Văn bản chuẩn',
  'Loại lỗi',
  'Chi tiết từ bản chép sang bản chuẩn',
]

function summarize(rows) {
  let total = 0,
    sub = 0,
    del = 0,
    ins = 0,
    hit = 0
  const refWords = rows.flatMap((r) =>
    r.reference ? r.reference.split(' ') : [],
  )
  const mistakes = [],
    pairs = new Map()
  for (const row of rows) {
    const n = count(row.reference),
      m = count(row.prediction)
    const pos =
      n === 0
        ? total === 0
          ? 'Đầu câu'
          : (total === refWords.length ? 'Cuối câu · ' : '') +
            'Sau từ thứ ' +
            total +
            ' (“' +
            refWords[total - 1] +
            '”)'
        : n === 1
          ? String(total + 1)
          : [total + 1, total + n].join('–')
    total += n
    if (row.type === 'equal') {
      hit++
      continue
    }
    // A merged alignment groups one substitution with deletions or insertions.
    sub += Math.min(n, m)
    del += Math.max(n - m, 0)
    ins += Math.max(m - n, 0)
    const changes = {}
    for (const [key, label] of Object.entries(parts)) {
      const item = row.detail?.[key]
      if (item && !item.correct)
        changes[key] =
          label +
          ' · ' +
          (item.prediction || '∅') +
          ' → ' +
          (item.reference || '∅')
    }
    const pair = (row.prediction || '∅') + ' → ' + (row.reference || '∅')
    pairs.set(pair, (pairs.get(pair) || 0) + 1)
    mistakes.push({
      ...row,
      pos,
      changes,
    })
  }
  const repeated = [...pairs]
    .filter(([, n]) => n > 1)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
  return { total, hit, sub, del, ins, mistakes, repeated }
}

function download(data, stats) {
  const { total, hit, sub, del, ins, mistakes } = stats
  const rows = [
    ['WER', 'CER', 'Từ chuẩn', 'Khớp', 'Thay thế', 'Thiếu', 'Thừa'],
    [percent(data.wer), percent(data.cer), total, hit, sub, del, ins],
    [],
    ['Câu', 'Văn bản chuẩn', 'Bản chép', 'Số phép sửa', 'WER', 'CER'],
    ...data.sentences.map((item, i) => [
      i + 1,
      item.reference,
      item.prediction,
      item.edits,
      percent(item.wer),
      percent(item.cer),
    ]),
    [],
    headers,
    ...mistakes.map((w) => [
      w.pos,
      w.prediction,
      w.reference,
      types[w.type],
      Object.values(w.changes).join(' / '),
    ]),
  ]
  const csv = rows
    .map((row) =>
      row
        .map((value) => '"' + String(value).replaceAll('"', '""') + '"')
        .join(','),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' }),
  )
  a.download = 'VietVoice-phan-tich-loi.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

function Pager({ page, setPage, size, total }) {
  if (total <= size) return null
  return (
    <div className="pager">
      <button disabled={!page} onClick={() => setPage(page - 1)}>
        Trước
      </button>
      <span>
        {page + 1} / {Math.ceil(total / size)}
      </span>
      <button
        disabled={(page + 1) * size >= total}
        onClick={() => setPage(page + 1)}
      >
        Sau
      </button>
    </div>
  )
}

function Diff({ rows }) {
  const [page, setPage] = useState(0)
  const part = rows.slice(page * 180, (page + 1) * 180)
  return (
    <>
      {' '}
      <p className="diff">
        {part.map((w, i) => (
          <span key={i}>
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
      <Pager page={page} setPage={setPage} total={rows.length} size={180} />
    </>
  )
}

function Sentences({ data }) {
  const [onlyErrors, setOnlyErrors] = useState(false)
  const [page, setPage] = useState(0)
  const all = data.sentences.map((item, i) => ({ ...item, number: i + 1 }))
  const wrong = all.filter((s) => s.edits > 0)
  const rows = onlyErrors ? wrong : all
  return (
    <section className="sentences">
      <div className="summaryHead row">
        <h3>Phân tích theo câu ({all.length})</h3>
        <label>
          <input
            type="checkbox"
            checked={onlyErrors}
            onChange={(e) => {
              setOnlyErrors(e.target.checked)
              setPage(0)
            }}
          />{' '}
          Chỉ câu có lỗi ({wrong.length})
        </label>
      </div>
      <small>
        Câu được chia theo văn bản chuẩn. Mở từng câu để xem bản chép và phần
        khác biệt.
      </small>
      {rows.slice(page * 8, page * 8 + 8).map((item) => (
        <details key={item.number}>
          <summary>
            <b>Câu {item.number}</b>
            <span>{item.reference}</span>
            <strong className={item.edits ? 'hasError' : ''}>
              WER {percent(item.wer)}
            </strong>
            <strong>CER {percent(item.cer)}</strong>
          </summary>
          <div className="sentenceBody">
            <p>
              <b>Chuẩn</b> {item.reference}
            </p>
            <p>
              <b>Bản chép</b>{' '}
              {item.prediction || 'Không nhận dạng được câu này'}
            </p>
            {item.edits ? (
              <>
                <small>
                  {item.edits} phép sửa · Gạch đỏ là phần thừa hoặc sai, xanh là
                  nội dung cần thêm.
                </small>
                <Diff rows={data.word_analysis.slice(item.start, item.end)} />
              </>
            ) : (
              <small>Khớp hoàn toàn sau chuẩn hóa.</small>
            )}
          </div>
        </details>
      ))}
      {!rows.length && <p>Không có câu sai.</p>}
      <Pager page={page} setPage={setPage} total={rows.length} size={8} />
    </section>
  )
}

export default function Report({ data }) {
  const [page, setPage] = useState(0)
  function changeFilter(key) {
    setPage(0)
    setFilter(key)
  }

  const [filter, setFilter] = useState('')
  const stats = useMemo(() => summarize(data.word_analysis), [data])
  const { total, hit, sub, del, ins, mistakes, repeated } = stats
  const matches = (w, key) => !key || w.type === key || key in w.changes
  const shown = mistakes.filter((w) => matches(w, filter))
  const groups = Object.entries({ ...types, ...parts })
    .map(([key, label]) => ({
      key,
      label,
      n: mistakes.filter((w) => matches(w, key)).length,
    }))
    .filter((g) => g.n)
  const phonemes = groups
    .filter((g) => g.key in parts)
    .sort((a, b) => b.n - a.n)
  return (
    <div className="report">
      <div className="summaryHead row">
        <h3>Kết quả đối chiếu</h3>
        <button className="outline" onClick={() => download(data, stats)}>
          <Download />
          Tải báo cáo CSV
        </button>
      </div>
      <div className="metrics">
        <span>
          Tỷ lệ lỗi từ (WER)<b>{percent(data.wer)}</b>
          <small>
            {sub + del + ins} phép sửa / {total} từ chuẩn
          </small>
        </span>
        <span>
          Tỷ lệ lỗi ký tự (CER)<b>{percent(data.cer)}</b>
          <small>Tính cả khoảng trắng sau chuẩn hóa</small>
        </span>
      </div>
      <div className="counts">
        {[
          ['Khớp', hit],
          ['Thay thế', sub],
          ['Thiếu', del],
          ['Thừa', ins],
        ].map(([name, n]) => (
          <div key={name}>
            {name} <strong>{n}</strong>
          </div>
        ))}
      </div>
      <Sentences data={data} />
      {!mistakes.length ? (
        <p>Hai văn bản khớp sau khi chuẩn hóa.</p>
      ) : (
        <>
          {phonemes.length > 0 && (
            <section className="breakdown">
              <h3>Thành phần khác nhau trong các từ bị thay thế</h3>
              {phonemes.map((g) => (
                <button
                  key={g.key}
                  aria-pressed={filter === g.key}
                  onClick={() => changeFilter(filter === g.key ? '' : g.key)}
                >
                  <span>{g.label}</span>
                  <span className="track">
                    <i style={{ width: (100 * g.n) / sub + '%' }} />
                  </span>
                  <b>
                    {g.n} / {sub}
                  </b>
                </button>
              ))}
              <small>
                Một từ có thể khác ở nhiều thành phần. Chọn một hàng để lọc bảng
                chi tiết.
              </small>
            </section>
          )}
          {repeated.length > 0 && (
            <div className="repeats">
              <h3>Nhầm lẫn lặp lại</h3>
              {repeated.map(([pair, n]) => (
                <span key={pair}>
                  {pair} <b>× {n}</b>
                </span>
              ))}
            </div>
          )}
          <h3>Đối chiếu toàn văn</h3>
          <Diff key={data.prediction} rows={data.word_analysis} />
          <small>
            Gạch đỏ là phần cần bỏ. Màu xanh là nội dung chuẩn cần thêm.
          </small>
          <div className="summaryHead row">
            <h3>Chi tiết lỗi ({shown.length})</h3>
            <select
              aria-label="Lọc loại lỗi"
              value={filter}
              onChange={(e) => changeFilter(e.target.value)}
            >
              <option value="">Tất cả ({mistakes.length})</option>
              {groups.map((g) => (
                <option key={g.key} value={g.key}>
                  {g.label} ({g.n})
                </option>
              ))}
            </select>
          </div>
          <div className="table">
            <table>
              <thead>
                <tr>
                  <th>Vị trí chuẩn</th>
                  <th>Bản chép</th>
                  <th>Văn bản chuẩn</th>
                  <th>Loại lỗi</th>
                  <th>Bản chép → chuẩn</th>
                </tr>
              </thead>
              <tbody>
                {shown.slice(page * 40, page * 40 + 40).map((w, i) => (
                  <tr key={i}>
                    <td data-label="Vị trí chuẩn">{w.pos}</td>
                    <td data-label="Bản chép">{w.prediction || '—'}</td>
                    <td data-label="Văn bản chuẩn">{w.reference || '—'}</td>
                    <td data-label="Loại lỗi">{types[w.type]}</td>
                    <td data-label="Bản chép → chuẩn">
                      {Object.keys(w.changes).length
                        ? Object.values(w.changes).map((v) => (
                            <div key={v}>{v}</div>
                          ))
                        : w.type === 'substitution'
                          ? 'Chưa phân loại'
                          : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={page} setPage={setPage} total={shown.length} size={40} />
          <small>
            ∅ là thành phần trống. Gộp hoặc tách từ có thể cần nhiều phép sửa
            trong WER. CSV chứa toàn bộ lỗi.
          </small>
        </>
      )}
    </div>
  )
}
