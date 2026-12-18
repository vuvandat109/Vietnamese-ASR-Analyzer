async function request(url, body, signal) {
  const response = await fetch(url, {
    method: 'POST',
    body,
    signal,
    headers: { 'Content-Type': 'application/octet-stream' },
  })
  if (!response.ok) {
    const error = await response.json().catch(() => ({}))
    throw new Error(error.detail || 'Máy chủ chưa nhận dạng được âm thanh.')
  }
  return response
}

export async function transcribeFile(api, file, signal, update) {
  const res = await request(api + '/api/v1/asr/stream', file, signal)
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let tail = '',
    text = '',
    progress = 0
  while (true) {
    const { value, done } = await reader.read()
    if (done) break
    const lines = (tail + value).split('\n')
    tail = lines.pop()
    for (const line of lines) {
      const part = JSON.parse(line)
      if (part.error) throw new Error(part.error)
      if (part.raw) text = (text + ' ' + part.raw).trim()
      progress = part.progress
      update(text, progress)
    }
  }
  if (progress !== 1)
    throw new Error('Kết nối bị ngắt. Bản chép mới có một phần.')
  return text
}

export async function liveSpeech(api, recorder, update, fail) {
  const ctx = new AudioContext()
  try {
    await ctx.resume()
    await ctx.audioWorklet.addModule('/speech-pcm.js')
    const node = new AudioWorkletNode(ctx, 'speech-pcm')
    ctx
      .createMediaStreamSource(recorder.stream)
      .connect(node)
      .connect(ctx.destination)
    const abort = new AbortController()
    let frames = [],
      quiet = 0,
      voice = false,
      committed = '',
      running = null,
      failed = false
    const queue = []
    let preview = null
    async function drain() {
      while (queue.length || preview) {
        const final = queue.length > 0
        const blocks = final ? queue.shift() : preview
        if (!final) preview = null
        const pcm = new Int16Array(blocks.length * 800)
        blocks.forEach((block, i) => pcm.set(block, i * 800))
        const response = await request(
          api + '/api/v1/asr/live?final=' + final,
          pcm,
          AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]),
        )
        const { raw } = await response.json()
        if (abort.signal.aborted) return
        const text = (committed + ' ' + raw).trim()
        if (final) committed = text
        update(text)
      }
    }
    function push(final) {
      if (failed || !voice) return
      if (final) {
        queue.push(frames)
        preview = null
        frames = []
        voice = false
        quiet = 0
      } else preview = frames.slice()
      if (!running)
        running = drain()
          .catch(() => {
            failed = true
            if (!abort.signal.aborted) fail()
          })
          .finally(() => {
            running = null
          })
    }
    node.port.onmessage = ({ data }) => {
      if (recorder.state !== 'recording' || failed) return
      const rms = Math.sqrt(data.reduce((s, v) => s + v * v, 0) / data.length)
      quiet = rms < 130 ? quiet + 1 : 0
      if (!quiet) voice = true
      frames.push(data)
      if (!voice && frames.length > 5) frames.shift()
      if (
        quiet >= 11 ||
        frames.length >= 200 ||
        (frames.length >= 145 && quiet >= 3)
      )
        push(true)
      else if (frames.length % 20 === 0) push(false)
    }
    return {
      pause: () => push(true),
      close(cancel = false) {
        node.port.onmessage = null
        node.disconnect()
        ctx.close()
        if (cancel) abort.abort()
        else push(true)
        return running
      },
    }
  } catch (e) {
    ctx.close()
    throw e
  }
}
