/* WebAudio buzzer (~2.7 kHz). Starts only after a user gesture. */
(function (BB) {
  const UI = BB.UI = BB.UI || {};
  let ctx = null, osc = null, gain = null, on = false;
  const A = UI.Audio = {
    unlock() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
          ctx = new AC(); gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
          osc = ctx.createOscillator(); osc.type = 'square'; osc.frequency.value = 2700; osc.connect(gain); osc.start();
        }
        if (ctx.state === 'suspended') ctx.resume();
      } catch (e) { ctx = null; }
    },
    setOn(v) {
      v = !!v && !UI.S.muted;
      if (v === on) return; on = v;
      try { if (ctx && gain) gain.gain.setTargetAtTime(v ? 0.04 : 0, ctx.currentTime, 0.01); } catch (e) { /* ignore */ }
    },
    isOn() { return on; },
  };
})(typeof window !== 'undefined' ? window.BB : globalThis.BB);
