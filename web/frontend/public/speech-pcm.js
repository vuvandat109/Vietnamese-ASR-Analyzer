/* global AudioWorkletProcessor, sampleRate, registerProcessor */
// Send 50 ms blocks of mono PCM. Average source samples before decimation.
class SpeechPCM extends AudioWorkletProcessor {
  constructor() {
    super()
    this.data = new Int16Array(800)
    this.index = this.phase = this.sum = this.n = 0
  }
  process(inputs) {
    const channel = inputs[0]?.[0]
    if (!channel) return true
    for (const value of channel) {
      this.sum += value
      this.n++
      this.phase += 16000
      if (this.phase >= sampleRate) {
        this.phase -= sampleRate
        this.data[this.index++] =
          Math.max(-1, Math.min(1, this.sum / this.n)) * 32767
        this.sum = this.n = 0
        if (this.index === this.data.length) {
          this.port.postMessage(this.data)
          this.index = 0
        }
      }
    }
    return true
  }
}
registerProcessor('speech-pcm', SpeechPCM)
