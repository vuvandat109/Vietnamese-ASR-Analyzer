function time(t) {
  const ms = Math.round(t * 1000)
  return (
    [
      Math.floor(ms / 3600000),
      Math.floor(ms / 60000) % 60,
      Math.floor(ms / 1000) % 60,
    ]
      .map((n) => String(n).padStart(2, '0'))
      .join(':') +
    ',' +
    String(ms % 1000).padStart(3, '0')
  )
}

export function subtitles(words) {
  let lines = [],
    group = []
  for (let i = 0; i < words.length; i++) {
    const w = words[i],
      next = words[i + 1]
    group.push(w.corrected || w.text)
    const start = words[i - group.length + 1].start
    if (
      !next ||
      next.start - w.end > 0.75 ||
      group.length >= 12 ||
      next.end - start > 5 ||
      group.join(' ').length >= 55
    ) {
      lines.push(
        [
          lines.length + 1,
          time(start) +
            ' --> ' +
            time(Math.min(w.end + 0.3, next?.start ?? Infinity)),
          group.join(' '),
        ].join('\n'),
      )
      group = []
    }
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([lines.join('\n\n') + '\n'], { type: 'application/x-subrip' }),
  )
  link.download = 'VietVoice.srt'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
