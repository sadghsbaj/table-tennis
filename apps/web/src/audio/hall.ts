// A shared stereo room response. Keep the attack dry, then return a few
// wall reflections followed by a progressively darker diffuse decay.
export function reflection(channel: Float32Array, rate: number, right: boolean): void {
  let seed = right ? 27463 : 3127;
  let low = 0;
  const scale = 0.016 * Math.sqrt(48000 / rate);
  for (let i = Math.floor(rate * 0.035); i < channel.length; i++) {
    seed = Math.imul(seed, 1664525) + 1013904223 >>> 0;
    const t = i / rate - 0.035;
    const noise = seed / 2147483648 - 1;
    low += (noise - low) * 0.34;
    channel[i] = scale * Math.exp(-9 * t) * (low + noise * 0.35 * Math.exp(-18 * t));
  }
  channel[Math.round(rate * (right ? 0.017 : 0.013))] = 0.19;
  channel[Math.round(rate * (right ? 0.026 : 0.031))] = -0.13;
  channel[Math.round(rate * (right ? 0.048 : 0.043))] = 0.09;
}

export function createHall(context: AudioContext, output: AudioNode = context.destination): {
  near: GainNode;
  far: BiquadFilterNode;
  master: GainNode;
} {
  const rate = context.sampleRate;
  const impulse = context.createBuffer(2, Math.ceil(rate * 0.76), rate);
  reflection(impulse.getChannelData(0), rate, false);
  reflection(impulse.getChannelData(1), rate, true);
  const room = context.createConvolver();
  room.normalize = false;
  room.buffer = impulse;
  const master = context.createGain();
  master.connect(output);
  room.connect(master);
  const near = context.createGain();
  const far = context.createBiquadFilter();
  far.frequency.value = Math.min(7800, rate * 0.4);
  far.Q.value = -3;
  for (const bus of [near, far]) {
    bus.connect(master);
    const send = context.createGain();
    send.gain.value = bus === near ? 0.48 : 0.91;
    bus.connect(send).connect(room);
  }
  return { near, far, master };
}
