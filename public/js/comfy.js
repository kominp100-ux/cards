// 같은 PC에서 켜진 ComfyUI와 통신한다. 폰을 연결했을 때만 relay.js가 결과를 폰으로 전달한다.
// 탭을 뒤로 숨기면 브라우저가 시계를 1분에 한 번까지 늦춘다. 따로 도는 시계(Worker)는 늦춰지지 않는다
let clock, turn = 0; const calls = new Map();
export const sleep = (ms) => new Promise((ok) => {
  try { if (!clock) { clock = new Worker(URL.createObjectURL(new Blob(['onmessage=(e)=>setTimeout(()=>postMessage(e.data[0]),e.data[1])'], { type: 'text/javascript' }))); clock.onmessage = (e) => { calls.get(e.data)?.(); calls.delete(e.data); }; } } catch { return void setTimeout(ok, ms); }
  calls.set(++turn, ok); clock.postMessage([turn, ms]);
});
const PORTS = [8189, 8188];
// 이 PC에서 개발 서버로 열었을 때는 개발 서버가 로컬 AI에 대신 전해 준다(scripts/serve.mjs)
const BASES = [...(location.hostname === 'localhost' ? [`${location.origin}/comfy`] : []), ...PORTS.map((p) => `http://localhost:${p}`)];
const MODELS = { text: ['gemma4_e4b_it_int8_convrot.safetensors', 'qwen_3_4b.safetensors'], clip: ['qwen_3_4b.safetensors', 'qwen_3_4b_fp8_mixed.safetensors'], unet: ['z_image_turbo_bf16.safetensors', 'z_image_turbo_int8_convrot.safetensors'], vae: ['ae.safetensors'] };
// ComfyUI에 시키는 작업표. 검은 창(로컬 AI 켜기)에도 이 표를 그대로 넘겨, 사이트 창이 닫혀 있어도 폰에서 시킨 것을 똑같이 만든다
const textGraph = (m, prompt, system, seed) => ({
  1: { class_type: 'CLIPLoader', inputs: { clip_name: m.text, type: m.text.startsWith('qwen') ? 'lumina2' : 'stable_diffusion', device: 'default' } },
  2: { class_type: 'PrimitiveStringMultiline', inputs: { value: system } },
  3: { class_type: 'TextGenerateV2', inputs: { clip: ['1', 0], prompt, system_prompt: ['2', 0], max_length: 220, thinking: false, use_default_template: true, mtp: 'off', sampling_mode: 'on', 'sampling_mode.temperature': 0.6, 'sampling_mode.top_k': 40, 'sampling_mode.top_p': 0.92, 'sampling_mode.min_p': 0.05, 'sampling_mode.repetition_penalty': 1.05, 'sampling_mode.presence_penalty': 0, 'sampling_mode.seed': seed } },
  4: { class_type: 'PreviewAny', inputs: { source: ['3', 0] } },
});
const imageGraph = (m, prompt, seed) => ({
  1: { class_type: 'CLIPLoader', inputs: { clip_name: m.clip, type: 'lumina2', device: 'default' } },
  2: { class_type: 'UNETLoader', inputs: { unet_name: m.unet, weight_dtype: 'default' } },
  3: { class_type: 'VAELoader', inputs: { vae_name: m.vae } },
  4: { class_type: 'CLIPTextEncode', inputs: { clip: ['1', 0], text: prompt } },
  5: { class_type: 'ConditioningZeroOut', inputs: { conditioning: ['4', 0] } },
  6: { class_type: 'EmptySD3LatentImage', inputs: { width: 832, height: 1040, batch_size: 1 } },
  7: { class_type: 'ModelSamplingAuraFlow', inputs: { model: ['2', 0], shift: 3 } },
  8: { class_type: 'KSampler', inputs: { model: ['7', 0], positive: ['4', 0], negative: ['5', 0], latent_image: ['6', 0], seed, steps: 8, cfg: 1, sampler_name: 'res_multistep', scheduler: 'simple', denoise: 1 } },
  9: { class_type: 'VAEDecode', inputs: { samples: ['8', 0], vae: ['3', 0] } },
  10: { class_type: 'PreviewImage', inputs: { images: ['9', 0] } },
});
const dice = () => Math.floor(Math.random() * 1e12);
export class LocalAI {
  constructor() { this.base = null; this.patience = 60000; } // 이 시간 동안 응답이 없으면 멈춘 것으로 본다
  // 결과: ok | blocked(켜져 있지만 우리 사이트를 막음) | off | models(모델 없음)
  async connect() {
    let blocked = false;
    for (const base of BASES) {
      try {
        const r = await fetch(base + '/system_stats', { signal: AbortSignal.timeout(60000) });
        if (!r.ok) { blocked ||= r.status !== 502; continue; }
        const s = await r.json(); this.base = base;
        const [te, un, va, node] = await Promise.all([this.get('/models/text_encoders'), this.get('/models/diffusion_models'), this.get('/models/vae'), this.get('/object_info/TextGenerateV2')]);
        const pick = (want, have) => want.find((x) => have.includes(x));
        this.m = { text: pick(MODELS.text, te), clip: pick(MODELS.clip, te), unet: pick(MODELS.unet, un), vae: pick(MODELS.vae, va) };
        const missing = Object.entries(this.m).filter(([, v]) => !v).map(([k]) => MODELS[k].at(-1));
        if (!node.TextGenerateV2) missing.push('ComfyUI 최신 버전');
        if (missing.length) { this.base = null; return { state: 'models', missing: [...new Set(missing)] }; }
        return { state: 'ok', gpu: (s.devices[0]?.name || '').replace(/^cuda:\d+\s*/, '').split(' : ')[0] };
      } catch {
        try { await fetch(base + '/system_stats', { mode: 'no-cors', signal: AbortSignal.timeout(3000) }); blocked = true; } catch { /* 꺼져 있음 */ }
      }
    }
    return { state: blocked ? 'blocked' : 'off' };
  }
  // 개발 서버가 대신 전하다가 로컬 AI를 못 찾으면 502를 준다. 바로 부를 때처럼 연결이 끊긴 것으로 알린다
  async call(p, o) { const r = await fetch(this.base + p, { ...o, signal: AbortSignal.timeout(this.patience) }); if (r.status === 502) throw new TypeError('로컬 AI가 꺼져 있습니다'); return r; }
  async get(p) { const r = await this.call(p); if (!r.ok) throw new Error(`로컬 AI 응답 오류 ${r.status}`); return r.json(); }
  // 검은 창에 넘길 작업표와, 검은 창과 주고받는 쪽지(ComfyUI의 사용자 파일)
  graphs() { return { text: { nodes: textGraph(this.m, '%PROMPT%', '%SYSTEM%', '%SEED%'), out: ['4', 'text'] }, image: { nodes: imageGraph(this.m, '%PROMPT%', '%SEED%'), out: ['10', 'images'] } }; }
  async readNote(name) { const r = await this.call('/api/userdata/' + name); return r.ok ? r.json() : null; }
  async writeNote(name, o) { const r = await this.call('/api/userdata/' + name, { method: 'POST', body: JSON.stringify(o) }); if (!r.ok) throw new Error(`로컬 AI 응답 오류 ${r.status}`); }
  async run(prompt, onTick = () => {}) {
    const r = await this.call('/prompt', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ prompt }) });
    if (!r.ok) throw new Error('로컬 AI가 주문을 거절했습니다: ' + (await r.text()).slice(0, 200));
    const { prompt_id: id } = await r.json(); const t = Date.now(); let gone = 0;
    for (let n = 1; ; n++) {
      await sleep(500); const sec = Math.round((Date.now() - t) / 1000); onTick(sec);
      const h = (await this.get('/history/' + id))[id];
      if (h?.status?.status_str === 'error') throw new Error(h.status.messages?.find((m) => m[0] === 'execution_error')?.[1]?.exception_message || '로컬 AI 실행 오류');
      if (h) return h.outputs;
      // 결과도 없고 대기열에도 없으면, 도중에 다시 켜져서 사라진 작업이다. 막 끝나는 순간과 헷갈리지 않게 두 번 확인한다
      if (n % 4 === 0) { const q = await this.get('/queue'); gone = [...q.queue_running, ...q.queue_pending].some((x) => x[1] === id) ? 0 : gone + 1; if (gone > 1) throw new Error('로컬 AI가 도중에 다시 켜져 하던 작업이 사라졌습니다. 다시 눌러 주세요.'); }
      if (sec > 600) throw new Error('10분이 지나도 끝나지 않았습니다');
    }
  }
  async text(prompt, system, onTick) {
    const o = await this.run(textGraph(this.m, prompt, system, dice()), onTick);
    return o[4].text[0];
  }
  async image(prompt, onTick) {
    const o = await this.run(imageGraph(this.m, prompt, dice()), onTick);
    const i = o[10].images[0];
    return (await this.call(`/view?${new URLSearchParams({ filename: i.filename, subfolder: i.subfolder, type: i.type })}`)).blob();
  }
}
