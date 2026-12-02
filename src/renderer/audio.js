// Audio capture in the renderer. Two separate streams, never mixed:
//   them: the computer's sound output (the meeting app), via system loopback
//   you:  the microphone
// Each is converted to 16 kHz mono 16-bit PCM and sent to the main process
// with its speaker label.
(function () {
  const SAMPLE_RATE = 16000;
  const FRAME = 4096; // 256 ms per chunk

  let ctx = null;
  let streams = [];
  let nodes = [];
  let demoTimers = [];
  let playCtx = null;

  function processorFor(speaker) {
    const node = ctx.createScriptProcessor(FRAME, 1, 1);
    node.onaudioprocess = (event) => {
      const input = event.inputBuffer.getChannelData(0);
      const pcm = new Int16Array(input.length);
      for (let i = 0; i < input.length; i++) {
        const s = Math.max(-1, Math.min(1, input[i]));
        pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }
      window.whysly.audio.sendChunk(speaker, pcm.buffer);
    };
    node.connect(ctx.destination); // required for processing; outputs silence
    nodes.push(node);
    return node;
  }

  async function openMeetingAudio() {
    const display = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    display.getVideoTracks().forEach((t) => t.stop());
    if (!display.getAudioTracks().length) throw new Error('No system audio track');
    return new MediaStream(display.getAudioTracks());
  }

  async function openMic() {
    return navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }
    });
  }

  async function start(audioMode, demoStartAt) {
    stop();
    ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
    const problems = [];
    const demo = await window.whysly.app.demoConfig();

    try {
      const meeting = await openMeetingAudio();
      streams.push(meeting);
      ctx.createMediaStreamSource(meeting).connect(processorFor('them'));
    } catch (error) {
      problems.push(`Meeting audio is unavailable (${error.name || error.message}).`);
    }

    if (demo) {
      playDemo(demo, processorFor('you'), demoStartAt || Date.now());
    } else if (audioMode === 'both') {
      try {
        const mic = await openMic();
        streams.push(mic);
        ctx.createMediaStreamSource(mic).connect(processorFor('you'));
      } catch (error) {
        problems.push(error.name === 'NotAllowedError'
          ? 'Windows is blocking the microphone. Allow it in Settings > Privacy & security > Microphone. Their side is still transcribed.'
          : `Microphone unavailable (${error.name}).`);
      }
    }

    window.whysly.audio.reportStatus({
      ok: nodes.length > 0,
      fatal: nodes.length === 0,
      audioMode,
      problems
    });
  }

  /** Demo recording only: feed "your" recorded lines in place of the microphone. */
  async function playDemo(demo, youNode, startAt) {
    for (const clip of demo.clips) {
      const bytes = Uint8Array.from(atob(clip.audio), (c) => c.charCodeAt(0));
      const buffer = await ctx.decodeAudioData(bytes.buffer);
      demoTimers.push(setTimeout(() => {
        if (!ctx) return;
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        src.connect(youNode);
        src.start();
      }, Math.max(0, startAt + clip.at - Date.now())));
    }
  }

  function stop() {
    demoTimers.forEach(clearTimeout);
    demoTimers = [];
    nodes.forEach((n) => {
      n.onaudioprocess = null;
      n.disconnect();
    });
    nodes = [];
    streams.forEach((s) => s.getTracks().forEach((t) => t.stop()));
    streams = [];
    if (ctx) ctx.close().catch(() => {});
    if (playCtx) playCtx.close().catch(() => {});
    ctx = null;
    playCtx = null;
  }

  window.Capture = { start, stop };
})();
