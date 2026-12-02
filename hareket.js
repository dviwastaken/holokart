'use strict';
// Paket ve açılan kartlar fareyle ya da telefon eğimiyle hafifçe oynar.
// Yalnızca "Paket" sekmesindeki sahnede çalışır; koleksiyon kartları sadece üzerine gelince eğilir (app.js).
(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const sahne = document.querySelector('#sahne');
  const kartlar = document.querySelector('#kartlar');
  let hx = 0, hy = 0, x = 0, y = 0, raf = 0;
  const kisit = v => Math.max(-1, Math.min(1, v));

  function dongu() {
    if (document.hidden || !document.querySelector('#buyuk').hidden) { raf = 0; return; }
    x += (hx - x) * .08; y += (hy - y) * .08;
    sahne.style.transform = `perspective(900px) rotateX(${(-y * 5).toFixed(2)}deg) rotateY(${(x * 7).toFixed(2)}deg)`;
    const ust = kartlar.querySelector('.tas.son .kart.acik:not(:hover)');      // holo yalnız en üst kartta kayar
    [ust].filter(Boolean).forEach(k => {
      k.style.setProperty('--mx', (50 + x * 35).toFixed(0) + '%');
      k.style.setProperty('--my', (50 + y * 35).toFixed(0) + '%');
    });
    raf = (Math.abs(hx - x) + Math.abs(hy - y) > .002) ? requestAnimationFrame(dongu) : 0;
  }
  const hedef = (a, b) => { hx = kisit(a); hy = kisit(b); if (!raf) raf = requestAnimationFrame(dongu); };

  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse' || document.querySelector('#s-ac').hidden) return;
    hedef((e.clientX / innerWidth - .5) * 2, (e.clientY / innerHeight - .5) * 2);
  });

  // Telefon: eğim sensörü (iOS'ta ilk dokunuşta izin ister)
  let sensor = false;
  function dinle() {
    if (sensor) return; sensor = true;
    addEventListener('deviceorientation', e => {
      if (e.gamma == null || document.querySelector('#s-ac').hidden) return;
      hedef(e.gamma / 25, ((e.beta ?? 45) - 45) / 25);
    });
  }
  if (typeof DeviceOrientationEvent !== 'undefined') {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
      addEventListener('pointerdown', () => {
        DeviceOrientationEvent.requestPermission().then(s => { if (s === 'granted') dinle(); }).catch(() => {});
      }, {once: true});
    } else dinle();
  }
})();
