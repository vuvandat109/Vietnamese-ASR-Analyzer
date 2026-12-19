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
  const words = []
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
      words.push(...(part.words || []))
      update(text, progress, words)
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
    const queue = [],
      aligned = []
    let ticks = 0
    let preview = null
    // On a busy CPU, partial transcripts can cost more than the final pass.
    // Give each utterance an early preview and only refresh if inference keeps up.
    let secondsPerSecond = 0
    let lastPreview = 0
    async function drain() {
      while (queue.length || preview) {
        const final = queue.length > 0
        const { blocks, offset } = final ? queue.shift() : preview
        if (!final) preview = null
        const pcm = new Int16Array(blocks.length * 800)
        blocks.forEach((block, i) => pcm.set(block, i * 800))
        const started = performance.now()
        const response = await request(
          api + '/api/v1/asr/live?final=' + final,
          pcm,
          AbortSignal.any([abort.signal, AbortSignal.timeout(90000)]),
        )
        const { raw, words } = await response.json()
        if (abort.signal.aborted) return
        secondsPerSecond = (performance.now() - started) / (blocks.length * 50)
        const text = (committed + ' ' + raw).trim()
        if (final) {
          committed = text
          for (const w of words || [])
            aligned.push({ ...w, start: w.start + offset, end: w.end + offset })
        }
        update(text, aligned)
      }
    }
    function push(final) {
      if (failed || !voice) return
      if (final) {
        queue.push({ blocks: frames, offset: (ticks - frames.length) / 20 })
        preview = null
        frames = []
        lastPreview = 0
        voice = false
        quiet = 0
      } else preview = { blocks: frames.slice() }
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
      ticks++
      frames.push(data)
      if (!voice && frames.length > 5) frames.shift()
      if (
        quiet >= 11 ||
        frames.length >= 120 ||
        (frames.length >= 90 && quiet >= 3)
      )
        push(true)
      else if (!running && !quiet && frames.length >= 15) {
        const enoughTime = frames.length * (1 + secondsPerSecond) < 112
        const early = !lastPreview && frames.length <= 24
        if (
          early ||
          (enoughTime &&
            secondsPerSecond < 0.6 &&
            frames.length - lastPreview >= 20)
        ) {
          lastPreview = frames.length
          push(false)
        }
      }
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
