// 폰 카메라로 PC 화면의 QR을 찍는다. 영상은 이 폰 안에서만 보고 어디에도 보내지 않는다.
let load; const reader = () => (load ??= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('./jsqr.js', import.meta.url); s.onload = () => ok(self.jsQR); s.onerror = () => { load = null; no(new Error('load')); }; document.head.append(s); }));
const BAD = { NotAllowedError: '카메라가 막혀 있습니다. 주소창 왼쪽 아이콘을 눌러 카메라를 허용으로 바꾸거나, 폰의 카메라 앱으로 QR을 찍으세요.', NotFoundError: '카메라를 찾지 못했습니다. 폰의 카메라 앱으로 QR을 찍으세요.' };
// 찍은 연결 번호를 돌려준다. 그냥 닫으면 null
export async function scan(box) {
  const video = box.querySelector('video'), note = box.querySelector('p'), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true }); let live, shut = false;
  const end = () => { shut = true; live?.getTracks().forEach((t) => t.stop()); video.srcObject = null; }; box.addEventListener('close', end, { once: true }); note.textContent = '카메라를 켜는 중입니다. 브라우저가 물으면 허용을 눌러 주세요.'; note.classList.remove('bad'); box.showModal();
  try {
    if (!navigator.mediaDevices) throw Object.assign(new Error(), { name: 'NotFoundError' });
    const [read] = await Promise.all([reader(), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } } }).then((s) => { live = s; if (shut) end(); })]);
    if (shut) return null; video.srcObject = live; await video.play(); note.textContent = 'PC 화면의 QR을 네모 안에 비춰 주세요.'; c.width = c.height = 640;
    while (!shut) {
      const w = video.videoWidth, h = video.videoHeight, n = Math.min(w, h);
      if (n) { x.drawImage(video, (w - n) / 2, (h - n) / 2, n, n, 0, 0, 640, 640); const got = read(x.getImageData(0, 0, 640, 640).data, 640, 640, { inversionAttempts: 'dontInvert' })?.data; // 화면에 보이는 네모만 읽는다
        if (got) { const m = got.match(/^(https?:\/\/[^/]+)\/#pc=([0-9a-f]{32})$/); if (m?.[1] === location.origin) { box.close(); return m[2]; } note.textContent = '이 사이트의 QR이 아닙니다. PC에서 "폰에서도 쓰기"를 누르면 나오는 QR을 비춰 주세요.'; } }
      await new Promise((ok) => setTimeout(ok, 120));
    }
  } catch (e) { if (shut) return null; end(); note.textContent = BAD[e.name] || '카메라를 켜지 못했습니다. 폰의 카메라 앱으로 QR을 찍으세요.'; note.classList.add('bad'); }
  return null;
}
