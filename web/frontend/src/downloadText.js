import { strToU8, zipSync } from 'fflate'

function wordFile(text) {
  const paragraphs = text.split('\n').map((line) => {
    const safe = line
      .replace(/\p{Cc}/gu, ' ')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
    return '<w:p><w:r><w:t xml:space="preserve">' + safe + '</w:t></w:r></w:p>'
  })
  const files = {
    '[Content_Types].xml': strToU8(
      '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
    ),
    '_rels/.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
    ),
    'word/document.xml': strToU8(
      '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' +
        paragraphs.join('') +
        '</w:body></w:document>',
    ),
  }
  return new Blob([zipSync(files)], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  })
}

export function downloadText(text, type) {
  if (type === 'pdf') return window.print()
  const file =
    type === 'docx'
      ? wordFile(text)
      : new Blob(['\uFEFF', text], { type: 'text/plain;charset=utf-8' })
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = 'Ban-chep-' + Date.now() + '.' + type
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
