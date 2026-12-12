const audio = new AudioContext()
chrome.runtime.onMessage.addListener(({type}) => {
  if (type !== 'chime') return
  audio.resume()
  for (const [delay, frequency] of [[0, 784], [0.23, 1046]]) {
    const tone = audio.createOscillator()
    const volume = audio.createGain()
    const at = audio.currentTime + delay
    tone.frequency.value = frequency
    volume.gain.setValueAtTime(0, at)
    volume.gain.linearRampToValueAtTime(0.22, at + 0.015)
    volume.gain.exponentialRampToValueAtTime(0.0001, at + 1.5)
    tone.connect(volume).connect(audio.destination)
    tone.start(at)
    tone.stop(at + 1.5)
  }
})
