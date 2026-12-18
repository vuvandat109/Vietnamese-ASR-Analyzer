import { useRef, useState } from 'react'
import { History, Save, Trash2, X } from 'lucide-react'

async function access(mode, action) {
  const db = await new Promise((resolve, reject) => {
    const req = indexedDB.open('vietvoice-history', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('items')
      req.result.createObjectStore('titles')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(['items', 'titles'], mode)
      const request = action(tx.objectStore('items'), tx.objectStore('titles'))
      tx.oncomplete = () => resolve(request.result)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export default function Library({ snapshot, restore, disabled, onError }) {
  const dialog = useRef(null)
  const [rows, setRows] = useState([])
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(null)
  async function history() {
    try {
      const titles = await access('readonly', (_, titles) => titles.getAll())
      setRows(titles.reverse())
      if (!dialog.current.open) dialog.current.showModal()
    } catch {
      onError('Không mở được lịch sử trên trình duyệt này.')
    }
  }
  async function save() {
    setSaving(true)
    try {
      const id = Date.now()
      await access('readwrite', (items, titles) => {
        items.put(snapshot, id)
        return titles.put(
          { id, name: snapshot.file?.name || snapshot.text.slice(0, 42) },
          id,
        )
      })
      setSaved(snapshot.text)
      setTimeout(() => setSaved(null), 2500)
    } catch {
      onError(
        'Không lưu được phiên. Hãy kiểm tra dung lượng trình duyệt hoặc xuất tệp.',
      )
    } finally {
      setSaving(false)
    }
  }
  async function open(id) {
    try {
      const item = await access('readonly', (items) => items.get(id))
      if (!item) throw Error()
      if (restore(item)) dialog.current.close()
    } catch {
      dialog.current.close()
      onError('Không đọc được phiên đã lưu.')
    }
  }
  async function remove(id) {
    if (!confirm('Xóa phiên và tệp đã lưu trong trình duyệt này?')) return
    try {
      await access('readwrite', (items, titles) => {
        items.delete(id)
        return titles.delete(id)
      })
      history()
    } catch {
      dialog.current.close()
      onError('Không thể xóa phiên.')
    }
  }
  return (
    <div className="library">
      <button disabled={disabled} onClick={history}>
        <History />
        Lịch sử
      </button>
      {snapshot.text.trim() && (
        <button
          disabled={disabled || saving}
          title="Lưu tệp và bản chép trong trình duyệt này"
          onClick={save}
        >
          <Save />
          {saving
            ? 'Đang lưu…'
            : saved === snapshot.text
              ? 'Đã lưu'
              : 'Lưu trên máy'}
        </button>
      )}
      <dialog ref={dialog}>
        <div className="row">
          <h2>Lịch sử đã lưu</h2>
          <button
            aria-label="Đóng lịch sử"
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <p>
          Phiên gồm tệp và bản chép, chỉ lưu trong trình duyệt này. Xóa dữ liệu
          trang sẽ xóa các phiên.
        </p>
        {!rows.length && (
          <p>Chưa có phiên nào. Nhấn Lưu trên máy sau khi nhận dạng.</p>
        )}
        {rows.map((row) => (
          <div key={row.id} className="row saved">
            <button onClick={() => open(row.id)}>
              {row.name}
              <small>{new Date(row.id).toLocaleString('vi-VN')}</small>
            </button>
            <button aria-label="Xóa phiên" onClick={() => remove(row.id)}>
              <Trash2 />
            </button>
          </div>
        ))}
      </dialog>
    </div>
  )
}
