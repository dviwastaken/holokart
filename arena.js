'use strict';
// Arena sekmesi: koleksiyondan 30 kartlık deste, 7 kart el, hasar kapışması. Kurallar sunucuda (lib/duel.js), burada yalnızca çizim.
(() => {
  const ZAYIF = {ot: 'ateş', ateş: 'su', su: 'elektrik', elektrik: 'kaya', psişik: 'karanlık', normal: 'dövüş', dövüş: 'psişik',
    hayalet: 'karanlık', ejderha: 'ejderha', zehir: 'psişik', karanlık: 'dövüş', kaya: 'su', buz: 'ateş'};
  const MAL = {yaygin: 1, seyrek: 1, nadir: 2, epik: 2, efsane: 3, ozel: 3};
  const ASAMA = {'Temel': 0, '1. Aşama': 1, '2. Aşama': 2};
  const DESTE = 30, KOPYA = 3, MIN_TEMEL = 8;
  const hasar = k => Math.max(10, Math.round(k.hp * 0.5 / 10) * 10);
  const OZEL = {1000: {hp: 160, asama: 'Temel'}};   // Arena'da özel kartın dengeli değeri (koleksiyonda 99999 kalır)
  const kb = id => { const k = katalog.find(x => x.id === id); return k && OZEL[id] ? {...k, ...OZEL[id]} : k; };
  const uygun = k => k.asama in ASAMA;
  const bekle = ms => new Promise(f => setTimeout(f, ms));

  let ekran = 'lobi', mac = null, sonSeq = 0, mesgul = false, anim = false, secil = [], mod = null, taslak = new Map(), oyuncular = [], poll = 0;
  const kok = () => $('#arena');
  const dv = () => durum.arena || {};

  const sorgu = async (a, v = {}) => {
    if (mesgul || anim) return null;
    mesgul = true;
    const s = await api(a, v);
    mesgul = false;
    if (s.hata) { bildir(s.hata, true); return null; }
    if (s.oyuncu) { durum = s.oyuncu; ustGuncelle(); }
    return s;
  };

  window.arenaAc = () => {
    clearInterval(poll); poll = 0;
    if (dv().mac && (!mac || mac.faz === 'bitti' || mac.id !== dv().mac)) return macYukle(dv().mac);
    if (mac && mac.faz !== 'bitti') { ekran = 'mac'; return ciz(); }
    ekran = 'lobi'; ciz();
  };

  function ciz() {
    clearInterval(poll); poll = 0;
    if (ekran === 'deste') return desteCiz();
    if (ekran === 'mac' && mac) { macCiz(); if (mac.faz !== 'bitti' && !(mac.faz === 'oyun' && mac.sira === mac.ben) && !(mac.faz === 'hazirlik' && !mac.me.hazir)) poll = setInterval(yokla, 3000); return; }
    lobiCiz();
  }

  // ---------- lobi ----------
  async function lobiCiz() {
    const d = dv(), n = d.deste ? d.deste.length : 0;
    const onizle = (d.deste || []).slice(0, 6).map(id => `<img src="${ART(id)}" alt="">`).join('');
    kok().innerHTML = `<div class="a-lobi">
      <div class="a-skor"><span>🏆 ${d.w || 0}</span><span>💀 ${d.l || 0}</span></div>
      <button class="a-deste" id="aDeste"><div class="a-on">${onizle || '🃏'}</div><b>${n}/${DESTE}</b><i>✎</i></button>
      ${d.mac ? '<button id="aDevam" class="a-buyuk">▶ ⚔</button>' : `
      <div class="a-modlar">
        <button id="aBot" class="a-buyuk" ${n === DESTE ? '' : 'disabled'}>🤖</button>
        <form id="aDavet" class="a-davet"><input id="aAd" list="aListe" placeholder="👤" maxlength="16" autocomplete="off"><datalist id="aListe">${oyuncular.map(a => `<option value="${esc(a)}">`).join('')}</datalist><button ${n === DESTE ? '' : 'disabled'}>⚔ ✉</button></form>
      </div>`}
      ${(d.davetler || []).length ? `<div class="a-davetler">${d.davetler.map(x => `<div class="a-dv"><b>${esc(x.ad)}</b><button data-k="${esc(x.k)}" data-a="arena_kabul" ${d.mac || n !== DESTE ? 'disabled' : ''}>✔</button><button class="gri" data-k="${esc(x.k)}" data-a="arena_red">✖</button></div>`).join('')}</div>` : ''}
      <div class="a-kural"><span>🃏 ${DESTE}</span><span>✋ 7</span><span>⚡ +1</span><span>🎯 ×2</span><span>🏁 3</span></div>
    </div>`;
    $('#aDeste').onclick = () => { taslakKur(); ekran = 'deste'; ciz(); };
    if ($('#aDevam')) $('#aDevam').onclick = () => macYukle(d.mac);
    if ($('#aBot')) $('#aBot').onclick = async () => { const s = await sorgu('arena_bot'); if (s) { mac = null; sonSeq = 0; macGel(s); } };
    if ($('#aDavet')) $('#aDavet').onsubmit = async e => {
      e.preventDefault();
      const ad = $('#aAd').value.trim();
      if (!ad) return;
      if (await sorgu('arena_davet', {ad})) { bildir('✉ ✔'); $('#aAd').value = ''; }
    };
    $$('.a-dv button').forEach(b => b.onclick = async () => {
      const s = await sorgu(b.dataset.a, {k: b.dataset.k});
      if (!s) return;
      if (s.mac) { mac = null; sonSeq = 0; macGel(s); } else lobiCiz();
    });
    if (!oyuncular.length) api('liste').then(r => { oyuncular = (r.satirlar || []).filter(s => !s.ben).map(s => s.ad); $('#aListe') && ($('#aListe').innerHTML = oyuncular.map(a => `<option value="${esc(a)}">`).join('')); });
  }

  // ---------- deste kurucu ----------
  function taslakKur() {
    taslak = new Map();
    for (const id of dv().deste || []) taslak.set(id, (taslak.get(id) || 0) + 1);
  }
  const taslakN = () => [...taslak.values()].reduce((a, b) => a + b, 0);
  const taslakTemel = () => [...taslak].reduce((t, [id, n]) => t + (kb(id).asama === 'Temel' ? n : 0), 0);
  const sahipOlunan = () => katalog.map(k => kb(k.id)).filter(k => uygun(k) && durum.koleksiyon[k.id] > 0)
    .sort(nadirSira);

  let dAra = '', dNadir = '';
  function desteCiz() {
    const liste = sahipOlunan();
    const toplam = liste.reduce((t, k) => t + Math.min(durum.koleksiyon[k.id], KOPYA), 0);
    kok().innerHTML = `<div class="a-dkbar">
        <button id="dGeri" class="kucuk gri">‹</button>
        <span class="a-say" id="dN"></span>
        <span class="a-say" id="dT" title="Temel"></span>
        <button id="dOto" class="kucuk gri">✨</button>
        <button id="dKaydet">💾</button>
      </div>
      <div class="a-filtre">
        <input id="dAra" type="search" placeholder="🔍" autocomplete="off" value="${esc(dAra)}">
        <div id="dNadir" class="cipler">${[...SIRA].reverse().concat('').map(n => `<button type="button" class="cip${dNadir === n ? ' aktif' : ''}" data-n="${n}" style="--r:${RENK[n] || '#fff'}">${n ? SEMBOL[n] : 'Hepsi'}</button>`).join('')}</div>
      </div>
      ${toplam < DESTE ? `<p class="ipucu">🃏 ${toplam}/${DESTE} · 📦</p>` : ''}
      <div class="a-koleksiyon" id="dGrid"></div>`;
    $('#dGeri').onclick = () => { ekran = 'lobi'; ciz(); };
    $('#dOto').onclick = otoDeste;
    $('#dKaydet').onclick = async () => {
      const ids = [...taslak].flatMap(([id, c]) => Array(c).fill(id));
      if (await sorgu('arena_deste', {kartlar: ids.join(',')})) { bildir('💾 ✔'); ekran = 'lobi'; ciz(); }
    };
    $('#dAra').oninput = e => { dAra = e.target.value; dGrid(); };
    $('#dNadir').onclick = e => {
      const b = e.target.closest('.cip'); if (!b) return;
      dNadir = b.dataset.n;
      $$('#dNadir .cip').forEach(x => x.classList.toggle('aktif', x === b));
      dGrid();
    };
    $('#dGrid').onclick = e => {
      const b = e.target.closest('.dk'); if (!b) return;
      const id = +b.dataset.id, c = taslak.get(id) || 0, azalt = e.target.closest('.dk-e');
      if (azalt) { if (c <= 1) taslak.delete(id); else taslak.set(id, c - 1); }
      else if (c < Math.min(durum.koleksiyon[id], KOPYA) && taslakN() < DESTE) taslak.set(id, c + 1);
      else return;
      dGrid(true);
    };
    dGrid();
  }
  // Yalnızca kart ızgarasını ve sayaçları yeniler (arama kutusu odağını kaybetmez)
  function dGrid(kaydir) {
    const n = taslakN(), tm = taslakTemel(), q = dAra.trim().toLocaleLowerCase('tr');
    $('#dN').textContent = `🃏 ${n}/${DESTE}`; $('#dN').classList.toggle('tam', n === DESTE);
    $('#dT').textContent = `🥚 ${tm}/${MIN_TEMEL}`; $('#dT').classList.toggle('tam', tm >= MIN_TEMEL);
    $('#dKaydet').disabled = !(n === DESTE && tm >= MIN_TEMEL);
    const liste = sahipOlunan().filter(k => (!dNadir || k.nadir === dNadir) && (!q || k.ad.toLocaleLowerCase('tr').includes(q)));
    const sy = scrollY;
    $('#dGrid').innerHTML = liste.map(dkKart).join('') || '<p class="bos-not">—</p>';
    if (kaydir) scrollTo({top: sy});
  }
  function dkKart(k) {
    const c = taslak.get(k.id) || 0, t = TIP[k.tip] || TIP.normal;
    return `<div class="dk nadir-${k.nadir}${c ? ' sec' : ''}" data-id="${k.id}" style="--t:${t.c};--r:${RENK[k.nadir]}">
      <img src="${ART(k.id)}" alt="" loading="lazy" draggable="false"><b>${esc(k.ad)}</b>
      <u>${enj(k.tip)}<span>❤ ${k.hp}</span><em>${SEMBOL[k.nadir]}</em></u>
      ${k.asama !== 'Temel' ? `<small class="as">${k.asama[0]}</small>` : ''}
      ${c ? `<span class="dk-n">${c}</span><button class="dk-e">−</button>` : ''}</div>`;
  }
  function otoDeste() {
    const liste = sahipOlunan();
    taslak = new Map();
    const al = k => { const c = taslak.get(k.id) || 0; if (c < Math.min(durum.koleksiyon[k.id], 2) && taslakN() < DESTE) { taslak.set(k.id, c + 1); return true; } return false; };
    const temeller = liste.filter(k => k.asama === 'Temel').sort((a, b) => b.hp - a.hp);
    for (const k of temeller) { while (taslakTemel() < MIN_TEMEL && al(k)) {} }
    for (const k of [...liste].sort((a, b) => b.hp - a.hp)) { while (al(k)) {} }
    for (const k of liste) { while (taslakN() < DESTE && (taslak.get(k.id) || 0) < Math.min(durum.koleksiyon[k.id], KOPYA)) taslak.set(k.id, (taslak.get(k.id) || 0) + 1); }
    desteCiz();
  }

  // ---------- maç ----------
  async function macYukle(id) {
    const s = await sorgu('arena_izle', {id, son: 0});
    if (!s) {
      await sorgu('arena_temizle');          // kaydı silinmiş maçın işaretçisini kaldır, lobi kilitli kalmasın
      ekran = 'lobi'; return ciz();
    }
    mac = null; sonSeq = 0; macGel(s, true);
  }
  async function macGel(s, sessiz) {
    const eski = mac;
    if (!sessiz && eski) {
      anim = true;                           // animasyon sürerken eski ekrandan yeni eylem gitmesin
      try { await olaylariOynat(s.ev || []); } finally { anim = false; }
    }
    mac = s.mac; sonSeq = mac.seq; ekran = 'mac'; secil = []; mod = null;
    ciz();
    if (mac.faz === 'bitti') bitisGoster();
  }
  async function yokla() {
    if (mesgul || anim || !mac || $('#s-arena').hidden) return;
    const s = await api('arena_izle', {id: mac.id, son: sonSeq});
    if (s.hata || !s.mac || s.mac.seq === sonSeq) return;
    if (mesgul) return;
    macGel(s);
  }
  async function hamle(x, v = {}) {
    const s = await sorgu('arena_hamle', {id: mac.id, x, son: sonSeq, ...v});
    if (s) macGel(s);
    return s;
  }

  const pk = (x, h, o = {}) => {
    if (!x) return `<div class="pk bos${o.cls ? ' ' + o.cls : ''}" data-h="${h}"></div>`;
    const k = kb(x.id), t = TIP[k.tip] || TIP.normal, cost = MAL[k.nadir];
    return `<div class="pk${o.cls ? ' ' + o.cls : ''}" data-h="${h}" data-s="${o.s || ''}" style="--t:${t.c};--r:${RENK[k.nadir]}">
      <img src="${ART(k.id)}" alt="" draggable="false">
      <b>${esc(k.ad)}</b>
      <div class="hp"><i style="width:${Math.max(0, x.hp / x.max * 100)}%"></i><span>${x.hp}</span></div>
      <div class="en ${x.e >= cost ? 'ok' : ''}"><span>${'⚡'.repeat(Math.min(x.e, 5))}</span><small>${x.e}/${cost}</small></div>
      <i class="tp">${enj(k.tip)}</i></div>`;
  };
  const el = (id, i, o = {}) => {
    const k = kb(id), t = TIP[k.tip] || TIP.normal;
    return `<button class="hk nadir-${k.nadir}${o.sec ? ' sec' : ''}${o.ok ? ' ok' : ''}" data-i="${i}" style="--t:${t.c};--r:${RENK[k.nadir]}">
      <img src="${ART(k.id)}" alt="" draggable="false"><b>${esc(k.ad)}</b>
      <u>${enj(k.tip)}<span>❤ ${k.hp}</span></u><span class="hk-s"><span>⚔ ${hasar(k)}</span><span>⚡ ${MAL[k.nadir]}</span></span>
      ${k.asama !== 'Temel' ? `<small class="as">${k.asama[0]}</small>` : ''}</button>`;
  };
  const puanlar = p => `<span class="a-pip">${[0, 1, 2].map(i => `<i class="${i < p ? 'ac' : ''}"></i>`).join('')}</span>`;

  function evrilebilir(id, x) {
    if (!x) return false;
    const a = kb(id), b = kb(x.id);
    return ASAMA[a.asama] === ASAMA[b.asama] + 1 && a.tip === b.tip && x.g < mac.me.pt;
  }

  function macCiz() {
    const m = mac, me = m.me, r = m.rakip;
    const sira = m.faz === 'oyun' && m.sira === m.ben;
    const terfi = sira && !me.aktif;
    const hazirlik = m.faz === 'hazirlik';
    const ak = me.aktif && kb(me.aktif.id);
    const ilkTur = me.pt <= 1 && m.tur <= 2;
    const maliyet = ak ? MAL[ak.nadir] : 0;
    const saldirabilir = sira && me.aktif && !ilkTur && r.aktif && me.aktif.e >= maliyet;
    const enerjiEksik = sira && !terfi && me.aktif && me.aktif.e < maliyet && me.eh;   // saldırıyı engelleyen tek şey: enerji verilmedi
    const nedenYok = ilkTur ? 'İlk tur saldırı yok' : !r.aktif ? 'Hedef yok' : me.aktif ? `Enerji ${me.aktif.e}/${maliyet}: önce ⚡ ver` : '';
    const secKart = mod && mod.t === 'el' ? kb(me.el[mod.i]) : null;
    // hedef vurgusu
    const hedefOk = (h, x) => {
      if (!x || !sira) return false;
      if (terfi) return h !== 'a';
      if (mod && mod.t === 'enerji') return me.eh;
      if (mod && mod.t === 'geri') return h !== 'a' && me.aktif.e >= 1;
      if (mod && mod.t === 'el') return evrilebilir(me.el[mod.i], x);
      return false;
    };
    const bankHtml = (b, taraf) => [0, 1, 2].map(i => pk(b[i], i, {cls: taraf === 'me' && hedefOk(String(i), b[i]) ? 'hedef' : '', s: taraf})).join('');
    kok().innerHTML = `<div class="a-mac ${sira ? 'benim' : ''}">
      <div class="a-sat rk"><span class="a-ad">${r.bot ? '🤖' : '👤'} ${esc(r.ad)}</span>${puanlar(r.puan)}<span class="a-sy">✋${r.elN} 🂠${r.desteN}</span></div>
      <div class="a-alan rk"><div class="a-bank">${bankHtml(r.bank, 'rk')}</div>${pk(r.aktif, 'a', {cls: 'buyuk', s: 'rk'})}</div>
      <div class="a-orta">${hazirlik ? '' : `<span class="a-tur ${sira ? 'ben' : ''}">${sira ? (terfi ? '🔄' : '▶') : '⏳'}</span>`}<small>#${Math.ceil(m.tur / 2) || 0}</small></div>
      <div class="a-alan me">${pk(me.aktif, 'a', {cls: 'buyuk' + (hedefOk('a', me.aktif) ? ' hedef' : ''), s: 'me'})}<div class="a-bank">${bankHtml(me.bank, 'me')}</div></div>
      <div class="a-sat me"><span class="a-ad">👤 ${esc(me.ad)}</span>${puanlar(me.puan)}<span class="a-sy">🂠${me.desteN}</span></div>
      <div class="a-islem">
        ${hazirlik ? `<button id="aHazir" class="a-buyuk" ${secil.length && !me.hazir ? '' : 'disabled'}>${me.hazir ? '⏳' : '✔'}</button>` : `
        <button id="aEn" class="${mod && mod.t === 'enerji' ? 'sec' : ''}${enerjiEksik && !mod && !ilkTur ? ' ip' : ''}" ${sira && me.eh && !terfi ? '' : 'disabled'}>⚡</button>
        <button id="aGeri" class="${mod && mod.t === 'geri' ? 'sec' : ''}" ${sira && !terfi && me.gh && me.aktif && me.aktif.e >= 1 && me.bank.length ? '' : 'disabled'}>↩</button>
        <button id="aSaldir" class="a-buyuk${saldirabilir ? '' : ' pasif'}" ${sira && !terfi && me.aktif ? '' : 'disabled'}>⚔ ${ak ? hasar(ak) : ''}${ak ? `<small>⚡${me.aktif.e}/${maliyet}</small>` : ''}</button>
        <button id="aPas" class="gri" ${sira && !terfi ? '' : 'disabled'}>⏭</button>`}
        <button id="aTeslim" class="kucuk gri" title="🏳">🏳</button>
      </div>
      <div class="a-el" id="aEl">${me.el.map((id, i) => ({id, i, k: kb(id)})).sort((x, y) => nadirSira(x.k, y.k)).map(({id, i}) => {
        const k = kb(id);
        const ok = hazirlik ? k.asama === 'Temel' : sira && !terfi && (k.asama === 'Temel' ? me.bank.length < 3 : [me.aktif, ...me.bank].some(x => evrilebilir(id, x)));
        return el(id, i, {sec: hazirlik ? secil.includes(i) : mod && mod.t === 'el' && mod.i === i, ok});
      }).join('')}</div>
      ${hazirlik && secil.length ? `<p class="ipucu">🥇 ${secil.length ? esc(kb(me.el[secil[0]]).ad) : ''}</p>` : ''}
      ${m.faz === 'oyun' && !sira ? '<p class="ipucu">⏳</p>' : ''}
      ${m.faz === 'oyun' && !sira && !r.bot && Math.floor(Date.now() / 1000) - m.t > 86400 ? '<button id="aZaman" class="kucuk">⏰ 🏁</button>' : ''}
    </div>`;
    // olaylar
    $$('#aEl .hk').forEach(b => b.onclick = () => {
      const i = +b.dataset.i, k = kb(me.el[i]);
      if (hazirlik) {
        if (k.asama !== 'Temel' || me.hazir) return;
        secil = secil.includes(i) ? secil.filter(x => x !== i) : secil.length < 4 ? [...secil, i] : secil;
        return macCiz();
      }
      if (!sira || terfi) return;
      if (k.asama === 'Temel') return me.bank.length < 3 ? hamle('oyna', {i}) : bildir('🚫', true);
      mod = mod && mod.t === 'el' && mod.i === i ? null : {t: 'el', i};
      macCiz();
    });
    $$('.a-alan.me .pk:not(.bos), .a-alan.me .pk.bos').forEach(b => b.onclick = () => {
      if (!sira) return;
      const h = b.dataset.h, x = h === 'a' ? me.aktif : me.bank[+h];
      if (!x) return;
      if (terfi) return h !== 'a' ? hamle('terfi', {b: h}) : null;
      if (!mod) return;
      if (mod.t === 'enerji') return hamle('enerji', {h});
      if (mod.t === 'geri') return h !== 'a' ? hamle('geri', {b: h}) : null;
      if (mod.t === 'el' && evrilebilir(me.el[mod.i], x)) return hamle('evril', {i: mod.i, h});
    });
    if ($('#aHazir')) $('#aHazir').onclick = () => hamle('hazir', {ak: secil[0], b: secil.slice(1).join(',')});
    if ($('#aEn')) $('#aEn').onclick = () => {
      if (me.aktif && !me.bank.length) return hamle('enerji', {h: 'a'});   // seçecek başka kart yok: tek dokunuş
      mod = mod && mod.t === 'enerji' ? null : {t: 'enerji'}; macCiz();
    };
    if ($('#aGeri')) $('#aGeri').onclick = () => { mod = mod && mod.t === 'geri' ? null : {t: 'geri'}; macCiz(); };
    if ($('#aSaldir')) $('#aSaldir').onclick = () => saldirabilir ? hamle('saldir') : bildir(nedenYok, true);
    if ($('#aPas')) $('#aPas').onclick = () => hamle('pas');
    if ($('#aTeslim')) $('#aTeslim').onclick = () => { if (confirm('🏳?')) hamle('teslim'); };
    if ($('#aZaman')) $('#aZaman').onclick = async () => { const s = await sorgu('arena_zaman', {id: mac.id, son: sonSeq}); if (s) macGel(s); };
  }

  // ---------- animasyon ----------
  async function olaylariOynat(ev) {
    if (!ev.length || $('#s-arena').hidden) return;
    for (const e of ev) {
      if (e.k === 'saldir') {
        const benim = e.p === mac.ben;
        const a = $(`.a-alan.${benim ? 'me' : 'rk'} .pk.buyuk`), h = $(`.a-alan.${benim ? 'rk' : 'me'} .pk.buyuk`);
        if (a) a.classList.add(benim ? 'vur-yukari' : 'vur-asagi');
        await bekle(260);
        if (h) {
          h.classList.add('yedi');
          const f = document.createElement('div');
          f.className = 'a-dmg' + (e.z ? ' z' : '');
          f.textContent = '−' + e.d + (e.z ? ' 🎯' : '');
          h.appendChild(f);
          if (e.ko) h.classList.add('ko');
        }
        await bekle(e.ko ? 900 : 650);
      } else if (e.k === 'bitti') await bekle(200);
      else await bekle(140);
    }
  }
  function bitisGoster() {
    const kz = mac.kazanan === mac.ben;
    const d = document.createElement('div');
    d.className = 'a-bitis' + (kz ? ' kz' : '');
    d.innerHTML = `<div><i>${kz ? '🏆' : '💀'}</i><b>${mac.me.puan}–${mac.rakip.puan}</b>${mac.sebep === 'zaman' ? '<small>⏰</small>' : mac.sebep === 'teslim' ? '<small>🏳</small>' : ''}<button>✔</button></div>`;
    kok().appendChild(d);
    d.querySelector('button').onclick = () => { mac = null; ekran = 'lobi'; ciz(); };
  }
})();
