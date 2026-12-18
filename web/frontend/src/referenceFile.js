import { unzipSync } from 'fflate'

function decode(bytes) {
  const enc =
    bytes[0] === 255 && bytes[1] === 254
      ? 'utf-16le'
      : bytes[0] === 254 && bytes[1] === 255
        ? 'utf-16be'
        : 'utf-8'
  return new TextDecoder(enc, { fatal: true }).decode(bytes)
}

export async function readReference(file) {
  if (file.size > 10 * 1024 * 1024) throw Error('Tệp văn bản vượt quá 10 MB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  let text
  if (/\.txt$/i.test(file.name)) {
    try {
      text = decode(bytes)
      if (text.includes('\0')) throw Error()
    } catch {
      throw Error('Không đọc được TXT. Hãy lưu lại với mã hóa UTF-8.')
    }
  } else if (/\.docx$/i.test(file.name)) {
    try {
      const path = 'word/document.xml'
      let found = false
      const files = unzipSync(bytes, {
        filter: (e) => {
          if (e.name !== path) return false
          if (found || e.originalSize > 12 * 1024 * 1024) throw Error()
          found = true
          return true
        },
      })
      if (!files[path]) throw Error()
      const xml = decode(files[path])
      if (/<!DOCTYPE/i.test(xml)) throw Error()
      const doc = new DOMParser().parseFromString(xml, 'application/xml')
      if (doc.querySelector('parsererror')) throw Error()
      const lines = []
      for (const p of doc.getElementsByTagNameNS('*', 'p')) {
        let line = ''
        for (const el of p.getElementsByTagName('*')) {
          if (el.localName === 't') line += el.textContent
          if (el.localName === 'tab') line += ' '
          if (['br', 'cr'].includes(el.localName)) line += '\n'
        }
        if (line.trim()) lines.push(line)
      }
      text = lines.join('\n')
    } catch {
      throw Error(
        'Không đọc được tệp Word. Hãy lưu lại dưới dạng .docx không đặt mật khẩu.',
      )
    }
  } else
    throw Error(
      'Hãy chọn tệp Word (.docx) hoặc TXT. Với .doc, hãy lưu lại thành .docx.',
    )
  text = text.replace(/\r\n?/g, '\n').trim()
  if (!text)
    throw Error(
      'Không tìm thấy văn bản trong tệp. Hãy kiểm tra xem tài liệu có chứa chữ hay chỉ có ảnh.',
    )
  return text
}
