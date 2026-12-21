/* 雲端導播通話系統-WebTalk：指向性收音（近講門）
   一直量「背景雜音」有多大；只有比背景大很多的聲音（嘴巴貼近麥克風說話）才放行，
   旁邊的人聲、冷氣、鍵盤這些距離遠、音量接近背景的聲音會被關掉。
   門是看「比背景大多少」，不是看絕對音量，所以小聲講話一樣會過、靈敏度不變。 */
class VoiceGate extends AudioWorkletProcessor {
  constructor() {
    super();
    this.on = true;            // 指向性開關
    this.margin = 12;          // 要比背景大幾 dB 才放行（標準 12，強 18）
    this.range = 16;           // 也不能比「你自己最近說話的音量」小太多（標準 16，強 12）：旁邊的人比你小聲，就擋掉
    this.near = -200;          // 你自己最近說話的音量（dB），會慢慢往下降，換成小聲講也跟得上
    this.closed = 0.03;        // 關門時剩多少（-30 dB）
    this.floor = -60;          // 目前背景雜音（dB）
    this.gain = 1;             // 目前門的大小
    this.hold = 0;             // 說完話後多留一下，句尾不會被切掉
    this.holdBlocks = Math.round(0.28 * sampleRate / 128);
    this.atk = 1 - Math.exp(-1 / (0.004 * sampleRate));   // 開門 4ms
    this.rel = 1 - Math.exp(-1 / (0.12 * sampleRate));    // 關門 120ms
    this.port.onmessage = (e) => { const d = e.data || {}; if ('on' in d) this.on = !!d.on; if ('margin' in d) this.margin = d.margin; if ('closed' in d) this.closed = d.closed; if ('range' in d) this.range = d.range; };
    this.tick = 0;
  }
  process(inputs, outputs) {
    const inp = inputs[0], out = outputs[0];
    if (!inp || !inp.length || !inp[0]) return true;
    const x = inp[0], n = x.length;
    let ss = 0; for (let i = 0; i < n; i++) ss += x[i] * x[i];
    const db = 10 * Math.log10(ss / n + 1e-12);
    const pw = ss / n; this.env = (this.env || 0) + (pw - (this.env || 0)) * (pw > (this.env || 0) ? 0.35 : 0.04);
    const ev = 10 * Math.log10(this.env + 1e-12); // 平滑後的音量（看一個字一個字的大小，不看單一瞬間）
    // 背景雜音：變小時很快跟上，變大時慢慢跟（講話不會被當成背景）
    if (db < this.floor) this.floor += (db - this.floor) * 0.08;
    else this.floor += (db - this.floor) * 0.0006;
    if (this.floor < -85) this.floor = -85; if (this.floor > -28) this.floor = -28;
    // 你說話的音量：說話時往上追；沒在說話時每秒慢慢降 0.7 dB，換成小聲講也跟得上
    const open0 = ev > this.floor + this.margin;
    if (open0 && ev > this.near) this.near += (ev - this.near) * 0.2;
    else if (this.hold <= 0) this.near -= 0.7 * 128 / sampleRate;
    if (this.near < this.floor + this.margin + this.range) this.near = this.floor + this.margin + this.range;
    const thr = Math.max(this.floor + this.margin, this.near - this.range, -66);
    if (!this.on || ev > thr) this.hold = this.holdBlocks; else if (this.hold > 0) this.hold--;
    const target = this.hold > 0 ? 1 : this.closed;
    let g = this.gain;
    for (let c = 0; c < out.length; c++) {
      const xi = inp[c] || x, o = out[c]; g = this.gain;
      for (let i = 0; i < n; i++) { g += (target - g) * (target > g ? this.atk : this.rel); o[i] = xi[i] * g; }
    }
    this.gain = g;
    if (++this.tick % 40 === 0) this.port.postMessage({ open: this.hold > 0, floor: this.floor });
    return true;
  }
}
registerProcessor('webtalk-voicegate', VoiceGate);
