/* A soft chord that follows the hour, wind that follows the hand, one note per petal. */
const Sound = {
  ctx: null, on: false,
  start() {
    const c = this.ctx = new AudioContext(), len = c.sampleRate * 3.5, ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    const rev = c.createConvolver(); rev.buffer = ir; const wet = c.createGain(); wet.gain.value = .5; rev.connect(wet).connect(this.out);
    this.bus = c.createGain(); this.bus.connect(this.out); this.bus.connect(rev);
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 600; this.lp.connect(this.bus);
    this.pad = [0, 7, 12, 16].map((n, i) => {
      const o = c.createOscillator(), g = c.createGain(), l = c.createOscillator(), lg = c.createGain();
      o.type = i ? 'sine' : 'triangle'; o.frequency.value = 110 * 2 ** (n / 12); g.gain.value = .045; l.frequency.value = .05 + i * .023; lg.gain.value = .028;
      l.connect(lg).connect(g.gain); o.connect(g).connect(this.lp); o.start(); l.start(); return o;
    });
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    const ns = c.createBufferSource(); ns.buffer = nb; ns.loop = true; this.wf = c.createBiquadFilter(); this.wf.type = 'bandpass'; this.wf.Q.value = .7; this.wg = c.createGain(); this.wg.gain.value = 0;
    ns.connect(this.wf).connect(this.wg).connect(this.bus); ns.start();
  },
  toggle() {
    if (!this.ctx) this.start();
    this.on = !this.on; this.ctx.resume(); this.out.gain.setTargetAtTime(this.on ? .8 : 0, this.ctx.currentTime, .4); return this.on;
  },
  root(hour) { return [98, 110, 130.81, 146.83, 123.47, 110, 98][Math.floor(hour / 24 * 6.99)]; },
  update(hour, speed, wind, inside) {
    if (!this.on) return;
    const t = this.ctx.currentTime, r = this.root(hour), third = hour > 6 && hour < 18 ? 16 : 15;
    [0, 7, 12, third].forEach((n, i) => this.pad[i].frequency.setTargetAtTime(r * 2 ** (n / 12), t, 1.5));
    this.lp.frequency.setTargetAtTime(420 + 900 * (1 - inside) + speed * 600, t, .3);
    this.wg.gain.setTargetAtTime(.008 + wind * .018 + Math.min(speed, 1.5) * .05, t, .25); this.wf.frequency.setTargetAtTime(300 + speed * 700 + wind * 200, t, .3);
  },
  note(i, hour) {
    if (!this.on) return;
    const c = this.ctx, t = c.currentTime, f = this.root(hour) * 4 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i % 10] / 12);
    [[1, .16, 2.4], [2.76, .04, .7], [2, .05, 1.4]].forEach(([m, a, d]) => {
      const o = c.createOscillator(), g = c.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + d);
      o.connect(g).connect(this.bus); o.start(t); o.stop(t + d + .1);
    });
  },
};
