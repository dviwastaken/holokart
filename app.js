'use strict';
const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));

const SIRA = ['yaygin', 'seyrek', 'nadir', 'epik', 'efsane'];
// en nadir başta: özel, efsane, epik, nadir, seyrek, yaygın; eşitse HP yüksek önce
const nadirSira = (a, b) => ['ozel', ...SIRA].indexOf(b.nadir) - ['ozel', ...SIRA].indexOf(a.nadir) || b.hp - a.hp;
const RENK = {yaygin: '#9aa3b5', seyrek: '#4cc38a', nadir: '#4aa3ff', epik: '#b66cff', efsane: '#ffc83d', ozel: '#ff2d6f'};
const NADIR = {yaygin: 'Yaygın', seyrek: 'Seyrek', nadir: 'Nadir', epik: 'Epik', efsane: 'Efsane', ozel: 'Özel'};
const SEMBOL = {yaygin: '●', seyrek: '◆', nadir: '★', epik: '★', efsane: '✦', ozel: '❖'};
const ENERJI = {yaygin: 1, seyrek: 1, nadir: 2, epik: 2, efsane: 3, ozel: 3};
const TIP = {
  ot: {c: '#6cb653', e: '🌿', s: 'Vine Whip', z: 'ateş'},
  ateş: {c: '#e8643c', e: '🔥', s: 'Flamethrower', z: 'su'},
  su: {c: '#4a8fd9', e: '💧', s: 'Hydro Pump', z: 'elektrik'},
  elektrik: {c: '#f5cf3a', e: '⚡', s: 'Thunderbolt', z: 'kaya'},
  psişik: {c: '#a060b8', e: '🌀', s: 'Psychic', z: 'karanlık'},
  normal: {c: '#b9b6a8', e: '⚪', s: 'Tackle', z: 'dövüş'},
  dövüş: {c: '#b5602f', e: '✊', s: 'Karate Chop', z: 'psişik'},
  hayalet: {c: '#6b5b95', e: '👻', s: 'Shadow Ball', z: 'karanlık'},
  ejderha: {c: '#c99a2e', e: '🐉', s: 'Dragon Claw', z: 'ejderha'},
  zehir: {c: '#a45cb3', e: '☠', s: 'Poison Sting', z: 'psişik'},
  karanlık: {c: '#4a4a58', e: '🌙', s: 'Dark Pulse', z: 'dövüş'},
  kaya: {c: '#a8985c', e: '🪨', s: 'Rock Throw', z: 'su'},
  buz: {c: '#7fd3e8', e: '❄', s: 'Blizzard', z: 'ateş'},
};
const ART = id => id === 1000 ? 'teto.jpg?v=1' : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

// ---------- localStorage (kullanıcıya özel favori + son filtre) ----------
const depo = {
  al: (k, v) => { try { return JSON.parse(localStorage.getItem(k)) ?? v; } catch { return v; } },
  yaz: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
let durum = null, katalog = [], favoriler = new Set(), filtre = {nadir: '', tip: '', seri: '', fav: false}, paketler = [], secili = null;
const anahtar = t => `pk_${t}_${durum.ad.toLowerCase()}`;

async function api(a, veri = {}) {
  const f = new URLSearchParams();
  f.append('a', a);
  for (const k in veri) f.append(k, veri[k]);
  let r;
  try { r = await fetch('api.php', {method: 'POST', body: f, credentials: 'same-origin'}); }
  catch { return {hata: 'Sunucuya ulaşılamadı'}; }
  if (r.status === 401 && a !== 'sifredegis') { location.reload(); return {hata: 'Giriş gerekli'}; }
  try { return await r.json(); } catch { return {hata: 'Sunucu hatası'}; }
}

// ---------- mesajlar ----------
let tostSure;
function bildir(m, hata = false) {
  if (!m) return;
  const t = $('#tost');
  t.textContent = m; t.className = 'goster' + (hata ? ' hata' : '');
  clearTimeout(tostSure); tostSure = setTimeout(() => { t.className = ''; }, 2600);
}
// Sunucunun bildirdiği alanı kırmızı çerçeveyle işaretler
function alanIsaretle(r) {
  $$('.hatali').forEach(e => e.classList.remove('hatali'));
  if (!r || !r.alan) return;
  const es = {fiyat: '#ilanFiyat', istenen: '#slotIst', kart: '#slotBen'}[r.alan] || '#' + r.alan;
  $(es)?.classList.add('hatali');
}

// ---------- oturum ----------
$('#cikis').addEventListener('click', async () => { await api('cikis'); location.reload(); });

$('#sifreBtn').addEventListener('click', () => { $('#sifreForm').reset(); $('#sHata').textContent = ''; alanIsaretle(null); $('#sifreDlg').showModal(); });
$('#sIptal').addEventListener('click', () => $('#sifreDlg').close());
$('#sifreForm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await api('sifredegis', {eski: $('#sEski').value, yeni: $('#sYeni').value});
  alanIsaretle(r);
  if (r.hata) { $('#sHata').textContent = r.hata; return; }
  $('#sifreDlg').close();
  bildir(r.mesaj || 'Şifre değişti');
});

// Sayfa yalnızca girişliyken gelir (index.php kontrol eder)
(async () => {
  const r = await api('ben');
  if (r.oyuncu) basla(r.oyuncu);
})();

async function basla(oyuncu) {
  durum = oyuncu;
  const kr = await api('kartlar');
  katalog = kr.kartlar; paketler = kr.paketler;
  favoriler = new Set(durum.fav || []);
  filtre = {nadir: '', tip: '', seri: '', fav: false, ...depo.al(anahtar('filtre'), {})};
  $('#oyun').hidden = false; $('#ust').hidden = false; $('#menu').hidden = false;
  filtreKur(); ustGuncelle(); koleksiyonCiz(); ustAvatar();
  if (durum.bekleyen && durum.bekleyen.length) {
    secili = paketler.find(p => p.id === durum.bekleyenPaket) || paketler[0];
    kartlariGoster(durum.bekleyen);
  } else rafGoster();
}

function ustGuncelle() {
  $('#jeton').textContent = durum.jeton;
  $('#gunluk').hidden = !durum.gunlukHazir;
  $('#garanti').textContent = `✨ ${durum.garantiKalan}`;
  $('#garanti').title = 'Garantili nadir kart için kalan paket';
}
$('#gunluk').addEventListener('click', async () => {
  const r = await api('gunluk');
  if (r.oyuncu) { durum = r.oyuncu; ustGuncelle(); }
});

$$('#menu button').forEach(b => b.addEventListener('click', () => {
  $$('#menu button').forEach(x => x.classList.toggle('aktif', x === b));
  scrollTo({top: 0});
  for (const s of ['ac', 'koleksiyon', 'arena', 'pazar', 'siralama', 'profil']) $('#s-' + s).hidden = s !== b.dataset.sekme;
  if (b.dataset.sekme === 'arena') arenaAc();
  if (b.dataset.sekme === 'pazar') pazarYukle();
  if (b.dataset.sekme === 'koleksiyon') koleksiyonCiz();
  if (b.dataset.sekme === 'siralama') siralamaCiz();
  if (b.dataset.sekme === 'profil') profilAc(durum.ad);
}));

// ---------- PTCG kartı ----------
function enj(tip) { const t = TIP[tip] || TIP.normal; return `<i class="enj" style="--t:${t.c}">${t.e}</i>`; }
function kartHtml(k, o = {}) {
  const t = TIP[k.tip] || TIP.normal;
  const no = String(k.id).padStart(3, '0');
  const n = ENERJI[k.nadir];
  const hasar = Math.max(10, Math.round(k.hp / 3 / 10) * 10);
  const ad = o.yok ? '???' : esc(k.ad);
  const emb = (paketler.find(p => p.id === (k.set || 'temel')) || {}).amblem || '';
  return `<div class="kart nadir-${k.nadir}${o.acik ? ' acik' : ''}" style="--t:${t.c}" data-id="${k.id}">
    ${o.yeni ? '<span class="yeni">✦ YENİ</span>' : ''}
    <div class="cevir">
      <div class="arka"></div>
      <div class="yuz"><div class="cerceve">
        <div class="ust"><span class="asama">${esc(k.asama || 'Temel')}</span><span class="isim">${ad}</span>
          <span class="hp"><small>HP</small>${k.hp}${enj(k.tip)}</span></div>
        <div class="sanat"><img src="${ART(k.id)}" alt="" loading="lazy" draggable="false"><div class="holoA"></div></div>
        <div class="bilgi">NO. ${no} · ${esc(k.tip.toUpperCase())}</div>
        <div class="saldiri"><span class="enjler">${enj(k.tip).repeat(n)}</span><b>${t.s}</b><em>${hasar}</em></div>
        <div class="alt"><span>${enj(t.z)}×2</span><span>${'⚪'.repeat(n)}</span><span class="sembol">${emb} ${SEMBOL[k.nadir]} ${no}/${String(katalog.length).padStart(3, '0')}</span></div>
      </div><div class="holoB"></div></div>
    </div></div>`;
}

// eğim + holo parıltısı imleci izler
document.addEventListener('pointermove', e => {
  const k = e.target.closest?.('.kart.acik');
  if (!k || k.closest('#buyuk')) return;
  const r = k.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
  k.style.setProperty('--ry', ((x - .5) * 18).toFixed(1) + 'deg');
  k.style.setProperty('--rx', ((.5 - y) * 18).toFixed(1) + 'deg');
  k.style.setProperty('--mx', (x * 100).toFixed(0) + '%');
  k.style.setProperty('--my', (y * 100).toFixed(0) + '%');
});
document.addEventListener('pointerout', e => {
  const k = e.target.closest?.('.kart.acik');
  if (!k || k.contains(e.relatedTarget)) return;
  k.style.setProperty('--rx', '0deg'); k.style.setProperty('--ry', '0deg');
  k.style.setProperty('--mx', '50%'); k.style.setProperty('--my', '50%');
});

// ---------- pazar: satış + takas ----------
let ilanlar = [], pTur = '', ilanSec = null, ilanTur = 'sat';
const kartBul = id => katalog.find(k => k.id === id);
async function pazarYukle() { const r = await api('pazar'); ilanlar = r.ilanlar || []; pazarCiz(); }
function ilanHtml(i) {
  const k = kartBul(i.kart); if (!k) return '';
  const iptal = `<button class="kucuk gri" data-duzenle="${i.id}" title="Düzenle">✎</button><button class="kucuk gri" data-iptal="${i.id}" title="Sil">İptal</button>`;
  let alt;
  if (i.tur === 'sat') {
    alt = i.benim ? `<b class="fiyat"><i class="coin"></i>${i.fiyat}</b>${iptal}`
      : `<button class="kucuk" data-al="${i.id}" ${durum.jeton < i.fiyat ? 'disabled' : ''}><i class="coin"></i>${i.fiyat}</button>`;
  } else {
    const w = kartBul(i.istenen); if (!w) return '';
    const var_ = (durum.koleksiyon[w.id] || 0) > 0;
    alt = `<span class="ist" style="--r:${RENK[w.nadir]}" title="${esc(w.ad)}"><img src="${ART(w.id)}" alt=""><i>${esc(w.ad)}</i></span>` +
      (i.benim ? iptal : `<button class="kucuk" data-al="${i.id}" ${var_ ? '' : 'disabled'}>Takas</button>`);
  }
  const yok = !i.benim && !(durum.koleksiyon[k.id] > 0);
  return `<div class="ilan"><div class="hucre">${yok ? '<span class="eksik" title="Sende yok">✚</span>' : ''}${kartHtml(k, {acik: true})}</div>
    <div class="i-alt"><span class="satici tik" data-p="${esc(i.satici)}">${i.benim ? '👤' : ''} ${esc(i.satici)}</span><div class="i-eylem">${alt}</div></div></div>`;
}
function pazarCiz() {
  $('#pFiltre').innerHTML = [['', 'Hepsi'], ['sat', 'Satış'], ['takas', 'Takas'], ['eksik', 'Eksiklerim'], ['ben', 'Benim']]
    .map(([v, t]) => `<button class="cip${pTur === v ? ' aktif' : ''}" data-v="${v}">${t}</button>`).join('');
  const liste = ilanlar.filter(i => pTur === 'ben' ? i.benim : pTur === 'eksik' ? !i.benim && !(durum.koleksiyon[i.kart] > 0) : (!pTur || i.tur === pTur));
  $('#pIzgara').innerHTML = !ilanlar.length ? '<p class="bos-not">Henüz kayıt eklenmedi</p>'
    : liste.length ? liste.map(ilanHtml).join('') : '<p class="bos-not">Uygun kayıt bulunamadı</p>';
}
$('#pFiltre').addEventListener('click', e => { const b = e.target.closest('.cip'); if (!b) return; pTur = b.dataset.v; pazarCiz(); });
$('#pIzgara').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.duzenle) return ilanDuzenle(b.dataset.duzenle);
  const id = b.dataset.al || b.dataset.iptal; if (!id) return;
  b.disabled = true; $('#pHata').textContent = '';
  const r = await api(b.dataset.al ? 'al' : 'iptal', {id});
  if (r.oyuncu) { durum = r.oyuncu; ustGuncelle(); koleksiyonCiz(); bildir(r.mesaj); } else bildir(r.hata || 'Hata', true);
  pazarYukle();
});

// ilan verme penceresi: [kartım] ⇄ [istenen kart | fiyat]
const ONERI = {yaygin: 15, seyrek: 45, nadir: 120, epik: 320, efsane: 900, ozel: 99999};
let ilanDuzen = null, ilanIst = null, ilanFiyat = 100, fiyatDokunuldu = false, seModu = 'ben', seNadir = '';
const slotHtml = (k, bos) => k
  ? `<div class="pick sec" style="pointer-events:none">${kartHtml(k, {acik: true})}</div><b>${esc(k.ad)}</b>`
  : `<span class="bos-slot">${bos}</span>`;
function ilanCiz() {
  $$('#ilanTur button').forEach(b => b.classList.toggle('aktif', b.dataset.t === ilanTur));
  const sat = ilanTur === 'sat';
  $('#slotIst').hidden = sat;
  $('#slotBen').innerHTML = slotHtml(ilanSec != null ? kartBul(ilanSec) : null, '🎴');
  $('#slotIst').innerHTML = slotHtml(ilanIst != null ? kartBul(ilanIst) : null, '🔍');
  $('#slotBen').classList.toggle('aktif', !$('#secici').hidden && seModu === 'ben');
  $('#slotIst').classList.toggle('aktif', !$('#secici').hidden && seModu === 'ist');
  const k = ilanSec != null ? kartBul(ilanSec) : null;
  $('#orta').innerHTML = sat
    ? `<div class="fiyat-g"><button type="button" class="kucuk gri" data-d="-1">−</button><input id="ilanFiyat" type="number" inputmode="numeric" min="1" max="99999" value="${ilanFiyat}"><button type="button" class="kucuk gri" data-d="1">+</button></div>` +
      (k ? `<button type="button" class="cip oneri" data-o="${ONERI[k.nadir]}" style="--r:${RENK[k.nadir]}">✨ ${ONERI[k.nadir]}</button>` : '')
    : '<div class="ok">⇄</div>';
  const gecerli = ilanSec != null && (sat ? ilanFiyat >= 1 && ilanFiyat <= 99999 : ilanIst != null && ilanIst !== ilanSec);
  $('#ilanVer').disabled = !gecerli;
  $('#ilanVer').textContent = verMetni();
  $('#slotBen').classList.toggle('kilit', ilanDuzen != null);
}
// Düzenleme modunda "Kaydet", yeni ilanda "Yayınla · fiyat"
const verMetni = () => ilanDuzen != null ? 'Kaydet' : ilanTur === 'sat' ? `Yayınla · ${ilanFiyat}` : 'Yayınla';
function seciciCiz() {
  $('#seNadir').innerHTML = ['', ...SIRA].map(n => `<button type="button" class="cip${seNadir === n ? ' aktif' : ''}" data-n="${n}" style="--r:${RENK[n] || '#fff'}">${n ? SEMBOL[n] : 'Hepsi'}</button>`).join('');
  const q = $('#seAra').value.trim().toLocaleLowerCase('tr');
  const liste = katalog.filter(k => (seModu === 'ben' ? durum.koleksiyon[k.id] > 0 : k.id !== ilanSec)
    && (!seNadir || k.nadir === seNadir) && (!q || k.ad.toLocaleLowerCase('tr').includes(q))).sort(nadirSira);
  $('#seIzgara').innerHTML = liste.map(k => {
    const n = durum.koleksiyon[k.id] || 0;
    return `<div class="pick" data-id="${k.id}">${seModu === 'ben' && n > 1 ? `<span class="adet">×${n}</span>` : ''}${kartHtml(k, {acik: true})}</div>`;
  }).join('') || '<p class="bos-not">Uygun kayıt bulunamadı</p>';
}
function seciciAc(mod) {
  if (mod === 'ben' && ilanDuzen != null) return; // düzenlemede kart değişmez
  if ($('#secici').hidden === false && seModu === mod) { $('#secici').hidden = true; return ilanCiz(); }
  seModu = mod; $('#seAra').value = ''; $('#secici').hidden = false;
  seciciCiz(); ilanCiz();
}
function ilanAc() {
  ilanDuzen = null; ilanSec = null; ilanIst = null; ilanFiyat = 100; fiyatDokunuldu = false; seNadir = '';
  $('#ilanHata').textContent = ''; alanIsaretle(null);
  $('#ilanKutu').hidden = false;
  seciciAc('ben');
}
// Var olan ilanı aynı pencerede düzenle (id değişmez)
function ilanDuzenle(id) {
  const i = ilanlar.find(x => x.id === id && x.benim); if (!i) return;
  ilanDuzen = id; ilanSec = i.kart; ilanTur = i.tur;
  ilanIst = i.tur === 'takas' ? i.istenen : null;
  ilanFiyat = i.tur === 'sat' ? i.fiyat : ONERI[kartBul(i.kart).nadir];
  fiyatDokunuldu = true; seNadir = '';
  $('#ilanHata').textContent = ''; alanIsaretle(null);
  $('#secici').hidden = true; $('#ilanKutu').hidden = false;
  ilanCiz();
}
$('#ilanAc').addEventListener('click', ilanAc);
const ilanKapat = () => { $('#ilanKutu').hidden = true; };
$('#ilanKapat').addEventListener('click', ilanKapat);
$('#ilanKutu').addEventListener('click', e => { if (e.target.id === 'ilanKutu') ilanKapat(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#ilanKutu').hidden && $('#buyuk').hidden) ilanKapat(); });
$('#ilanTur').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  ilanTur = b.dataset.t; $('#ilanHata').textContent = '';
  if (ilanTur === 'sat' && seModu === 'ist') $('#secici').hidden = true;
  ilanCiz();
});
$('#slotBen').addEventListener('click', () => seciciAc('ben'));
$('#slotIst').addEventListener('click', () => seciciAc('ist'));
$('#seAra').addEventListener('input', seciciCiz);
$('#seNadir').addEventListener('click', e => { const b = e.target.closest('.cip'); if (!b) return; seNadir = b.dataset.n; seciciCiz(); });
$('#seIzgara').addEventListener('click', e => {
  const p = e.target.closest('.pick'); if (!p) return;
  const id = +p.dataset.id;
  if (seModu === 'ben') {
    ilanSec = id;
    if (ilanIst === id) ilanIst = null;
    if (!fiyatDokunuldu) ilanFiyat = ONERI[kartBul(id).nadir];
    $('#secici').hidden = ilanTur === 'sat' ? true : false;
    if (ilanTur === 'takas') { seModu = 'ist'; seciciCiz(); }
  } else { ilanIst = id; $('#secici').hidden = true; }
  ilanCiz();
});
$('#orta').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.o) { ilanFiyat = +b.dataset.o; fiyatDokunuldu = true; }
  if (b.dataset.d) {
    const adim = ilanFiyat >= 1000 ? 100 : ilanFiyat >= 100 ? 10 : ilanFiyat >= 20 ? 5 : 1;
    ilanFiyat = Math.max(1, Math.min(99999, ilanFiyat + adim * +b.dataset.d)); fiyatDokunuldu = true;
  }
  ilanCiz();
});
$('#orta').addEventListener('input', e => {
  if (e.target.id !== 'ilanFiyat') return;
  ilanFiyat = Math.max(0, Math.min(99999, parseInt(e.target.value, 10) || 0)); fiyatDokunuldu = true;
  $('#ilanVer').disabled = ilanSec == null || ilanFiyat < 1;
  $('#ilanVer').textContent = verMetni();
});
$('#ilanVer').addEventListener('click', async () => {
  if (ilanSec == null) return;
  const veri = ilanDuzen != null ? {id: ilanDuzen, tur: ilanTur} : {kart: ilanSec, tur: ilanTur};
  if (ilanTur === 'sat') veri.fiyat = ilanFiyat; else veri.istenen = ilanIst;
  $('#ilanVer').disabled = true;
  const r = await api(ilanDuzen != null ? 'ilanguncelle' : 'ilanver', veri);
  alanIsaretle(r);
  if (r.oyuncu) { durum = r.oyuncu; ilanKapat(); ustGuncelle(); koleksiyonCiz(); pazarYukle(); bildir(r.mesaj); }
  else { $('#ilanHata').textContent = r.hata || 'Hata'; $('#ilanVer').disabled = false; }
});

// ---------- kart büyütme: tıkla, imleç / telefon eğimiyle oyna ----------
const buyuk = $('#buyuk');
let bHedef = null;
function buyutKapat() { buyuk.hidden = true; $('.b-kart').innerHTML = ''; }
function buyut(id) {
  const k = katalog.find(x => x.id === id); if (!k) return;
  $('.b-kart').innerHTML = kartHtml(k, {acik: true});
  buyuk.hidden = false;
}
let bRaf = 0, bN = [0, 0];
function buyukEgim(nx, ny) { bN = [nx, ny]; if (!bRaf) bRaf = requestAnimationFrame(buyukYaz); }
function buyukYaz() {
  bRaf = 0; let [nx, ny] = bN;
  const el = $('.b-kart .kart'); if (!el) return;
  nx = Math.max(-1, Math.min(1, nx)); ny = Math.max(-1, Math.min(1, ny));
  el.style.setProperty('--ry', (nx * 16).toFixed(1) + 'deg');
  el.style.setProperty('--rx', (-ny * 16).toFixed(1) + 'deg');
  el.style.setProperty('--mx', ((nx + 1) * 50).toFixed(0) + '%');
  el.style.setProperty('--my', ((ny + 1) * 50).toFixed(0) + '%');
}
document.addEventListener('click', e => {
  const el = e.target.closest?.('.hucre:not(.yok) .kart, .tas.yigin .kart');
  if (el) buyut(+el.dataset.id);
});
buyuk.addEventListener('pointermove', e => {
  const el = $('.b-kart .kart'); if (!el) return;
  const r = el.getBoundingClientRect();
  buyukEgim((e.clientX - r.left - r.width / 2) / (innerWidth / 2), (e.clientY - r.top - r.height / 2) / (innerHeight / 2));
});
buyuk.addEventListener('click', e => { e.stopPropagation(); buyutKapat(); });
addEventListener('keydown', e => { if (e.key === 'Escape' && !buyuk.hidden) buyutKapat(); });
addEventListener('deviceorientation', e => {
  if (buyuk.hidden || e.gamma == null) return;
  buyukEgim(e.gamma / 25, ((e.beta ?? 45) - 45) / 25);
});

// ---------- booster paketi: sürükleyerek yırt, tıklayarak aç ----------
// aşama: kapali -> yirtildi (istek gidiyor) -> hazir -> kartlar
let asama = 'kapali', ilerleme = 0, tutuyor = false, istekte = false, cekilen = null, geriRaf = 0;

const paketStil = p => `--c1:${p.c1};--c2:${p.c2};--c3:${p.c3}`;
const paketIc = p => `<div class="p-govde folyo"><div class="p-amblem">${p.amblem}</div><b>${esc(p.ad)}</b><small>${esc(p.etiket)}</small></div>
    <div class="p-yirtik"></div><div class="p-sag folyo"></div><div class="p-sol folyo"></div><div class="p-kesik"></div>`;

function rafGoster() {
  asama = 'raf'; cekilen = null; secili = null;
  $('#sahne').querySelector('.paket')?.remove();
  $('#sahne').hidden = true; $('#sahne').style.removeProperty('--glow');
  $('#kartlar').hidden = true; $('#kartlar').innerHTML = '';
  $('#hepsi').hidden = true; $('#tamam').hidden = true; $('#geri').hidden = true;
  $('#raf').hidden = false; $('#ipucu').textContent = '';
  rafCiz(); ustGuncelle();
}
const KATEGORI = [
  {id: 'baslangic', ad: 'Başlangıç', paketler: ['temel']},
  {id: 'sezonluk', ad: 'Sezonluk', paketler: ['cadilar', 'kis']},
  {id: 'premium', ad: 'Premium', paketler: ['altin']},
];
let rafKat = '';
function paketUrun(p) {
  const n = durum.envanter?.[p.id] || 0;
  const t = Object.values(p.agirlik).reduce((x, y) => x + y, 0);
  const bar = SIRA.filter(r => p.agirlik[r]).map(r => `<i style="flex:${p.agirlik[r] / t};background:${RENK[r]}"></i>`).join('');
  return `<div class="urun" data-id="${p.id}">
    <div class="mini"><div class="paket mini-p" style="${paketStil(p)}">${paketIc(p)}</div></div>
    <div class="oran">${bar}</div>
    <div class="dugmeler">
      <button class="al" ${durum.jeton < p.fiyat ? 'disabled' : ''}><i class="coin"></i>${p.fiyat}</button>
      <button class="ac-b gri" ${n ? '' : 'disabled'}>Aç${n === 1 ? ' ×1' : ''}</button>
      ${n > 1 ? `<button class="ac-b hepsi-b gri" data-n="${Math.min(n, 10)}">×${Math.min(n, 10)}</button>` : ''}
    </div></div>`;
}
function rafCiz() {
  const sahip = paketler.filter(p => durum.envanter?.[p.id]);
  const chip = (id, ad) => `<button class="cip${rafKat === id ? ' aktif' : ''}" data-k="${id}">${ad}</button>`;
  let h = `<div class="kat-bar">${chip('', 'Tümü')}${KATEGORI.map(k => chip(k.id, k.ad)).join('')}</div>`;
  if (sahip.length && !rafKat) {
    const top = sahip.reduce((x, p) => x + durum.envanter[p.id], 0);
    h += `<section class="kat env"><h3>Çantam <span class="rozet">${top}</span></h3><div class="rafgrid">${sahip.map(paketUrun).join('')}</div></section>`;
  }
  for (const k of KATEGORI) {
    if (rafKat && rafKat !== k.id) continue;
    const l = k.paketler.map(id => paketler.find(p => p.id === id)).filter(Boolean);
    if (l.length) h += `<section class="kat"><h3>${k.ad}</h3><div class="rafgrid">${l.map(paketUrun).join('')}</div></section>`;
  }
  $('#raf').innerHTML = h;
}
$('#raf').addEventListener('click', async e => {
  const b = e.target.closest('button'); if (!b || b.disabled) return;
  if (b.dataset.k !== undefined) { rafKat = b.dataset.k; rafCiz(); return; }
  const id = b.closest('.urun').dataset.id;
  if (b.classList.contains('al')) {
    b.disabled = true;
    const r = await api('satinal', {paket: id});
    if (r.oyuncu) { durum = r.oyuncu; ustGuncelle(); $('#ipucu').textContent = ''; } else $('#ipucu').textContent = r.hata || 'Hata';
    rafCiz();
  } else if (b.classList.contains('ac-b')) paketKur(paketler.find(p => p.id === id), +b.dataset.n || 1);
});
$('#geri').addEventListener('click', () => { if (asama === 'kapali') rafGoster(); });

let topluAdet = 1;
function paketKur(p, adet = 1) {
  topluAdet = adet; secili = p; asama = 'kapali'; ilerleme = 0; tutuyor = false; istekte = false; cekilen = null;
  $('#raf').hidden = true; $('#sahne').hidden = false;
  $('#kartlar').hidden = true; $('#kartlar').innerHTML = '';
  $('#hepsi').hidden = true; $('#tamam').hidden = true; $('#geri').hidden = false;
  $('#sahne').style.setProperty('--glow', p.c2);
  $('#sahne').querySelector('.paket')?.remove();
  const el = document.createElement('div');
  el.className = 'paket'; el.id = 'paket'; el.style.cssText = paketStil(p);
  el.innerHTML = paketIc(p);
  $('#sahne').prepend(el);
  $('#ipucu').textContent = 'Üst kenardan sürükle';
  el.addEventListener('pointerdown', paketBasla);
  el.addEventListener('pointermove', paketSurukle);
  el.addEventListener('pointerup', paketBirak);
  el.addEventListener('pointercancel', paketBirak);
  el.addEventListener('click', () => { if (asama === 'hazir') kartlariGoster(cekilen); });
  ustGuncelle();
}
function ilerlemeYaz(p) { ilerleme = p; $('#paket')?.style.setProperty('--p', p.toFixed(3)); }

function paketBasla(e) {
  if (asama !== 'kapali' || istekte) return;
  const el = e.currentTarget, r = el.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width, y = e.clientY - r.top;
  if (x > .38 || x < -.14 || y > r.height * .3 || y < -30) return;   // üst kenar, paketin biraz dışı dahil
  cancelAnimationFrame(geriRaf);
  tutuyor = true;
  el.classList.add('surukle');
  el.setPointerCapture(e.pointerId);
  ilerlemeYaz(Math.max(0, x));
}
function paketSurukle(e) {
  if (!tutuyor || asama !== 'kapali') return;
  const r = e.currentTarget.getBoundingClientRect();
  const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
  if (x > ilerleme) ilerlemeYaz(x);
  if (ilerleme >= .97) yirtildi();
}
function paketBirak() {
  if (!tutuyor) return;
  tutuyor = false;
  const el = $('#paket');
  if (asama !== 'kapali' || !el) return;
  el.classList.remove('surukle');
  const geri = () => {                              // yarım bırakılırsa yapışır
    ilerlemeYaz(Math.max(0, ilerleme - .06));
    if (ilerleme > 0 && asama === 'kapali') geriRaf = requestAnimationFrame(geri);
  };
  geri();
}

async function yirtildi() {
  if (istekte || asama !== 'kapali') return;
  istekte = true; tutuyor = false; asama = 'yirtildi';
  ilerlemeYaz(1);
  const el = $('#paket');
  el.classList.remove('surukle'); el.classList.add('uc');
  const r = await api('ac', {paket: secili.id, adet: topluAdet});                         // tek istek; sunucu bekleyen paketi de geri verir
  istekte = false;
  if (r.oyuncu) { durum = r.oyuncu; ustGuncelle(); }
  if (r.kartlar) {                                   // yeni paket ya da yarım kalmış paket
    cekilen = r.kartlar; asama = 'hazir';
    el.classList.remove('uc'); el.classList.add('hazir');
    $('#ipucu').textContent = 'Tıkla';
  } else {
    rafGoster();
    $('#ipucu').textContent = r.hata || 'Hata';
  }
}

// ---------- kartlar: deste -> yığın ----------
let yigin = 0;
function kartlariGoster(liste) {
  asama = 'kartlar'; yigin = 0;
  $('#raf').hidden = true; $('#sahne').hidden = false; $('#geri').hidden = true;
  if (secili) $('#sahne').style.setProperty('--glow', secili.c2);
  const p = $('#paket');
  if (p) { p.classList.remove('hazir'); p.classList.add('git'); setTimeout(() => p.remove(), 400); }
  const kap = $('#kartlar');
  kap.innerHTML = liste.map((k, i) =>
    `<div class="tas deste" style="--i:${Math.min(i, 6)};z-index:${liste.length - i}">${kartHtml(k, {yeni: k.yeni})}</div>`).join('');
  kap.hidden = false;
  $('#hepsi').hidden = false; $('#hepsi').disabled = false; $('#tamam').hidden = true;
  $('#ipucu').textContent = 'Desteye tıkla';
}
$('#kartlar').addEventListener('click', e => { if (e.target.closest('.tas.deste')) sonrakiKart(); });
function sonrakiKart() {
  const t = $('#kartlar .tas.deste');             // DOM'da ilk = en üstteki
  if (!t) return;
  $$('#kartlar .tas.son').forEach(x => x.classList.remove('son'));
  t.classList.remove('deste'); t.classList.add('yigin', 'son');
  t.style.zIndex = 10 + (++yigin);
  t.style.setProperty('--d', (Math.random() * 10 - 5).toFixed(1) + 'deg');
  const el = t.querySelector('.kart');
  el.classList.add('acik');
  const k = katalog.find(x => x.id === +el.dataset.id);
  if (k) {
    $('#sahne').style.setProperty('--glow', RENK[k.nadir]);
    if (k.nadir === 'efsane' || k.nadir === 'epik') el.classList.add('efsane-parla');
  }
  if (!$('#kartlar .tas.deste')) { $('#hepsi').hidden = true; $('#tamam').hidden = false; $('#ipucu').textContent = ''; }
}
$('#hepsi').addEventListener('click', () => {
  $('#hepsi').disabled = true;
  const n = $$('#kartlar .tas.deste').length;
  for (let i = 0; i < n; i++) setTimeout(sonrakiKart, i * 450);
});
$('#tamam').addEventListener('click', async () => {
  $('#tamam').disabled = true;
  const r = await api('tamam');                    // sunucu: paket görüldü, yenisi açılabilir
  $('#tamam').disabled = false;
  if (r.oyuncu) { durum = r.oyuncu; koleksiyonCiz(); rafGoster(); }
});

// ---------- koleksiyon + filtre (son seçim localStorage'da) ----------
function filtreKur() {
  $('#fNadir').innerHTML = ['', ...SIRA].map(n =>
    `<button class="cip" data-n="${n}" style="--r:${RENK[n] || '#fff'}">${n ? NADIR[n] : 'Hepsi'}</button>`).join('');
  const tipler = [...new Set(katalog.map(k => k.tip))].sort();
  $('#fTip').innerHTML = '<option value="">Tüm tipler</option>' + tipler.map(t => `<option>${t}</option>`).join('');
  $('#fSeri').innerHTML = '<option value="">Tüm seriler</option>' + paketler.map(p => `<option value="${p.id}">${p.amblem} ${esc(p.ad)}</option>`).join('');
  $('#fSeri').value = filtre.seri;
  $('#fTip').value = filtre.tip; $('#fFav').checked = filtre.fav;
}
$('#fNadir').addEventListener('click', e => { if (e.target.dataset.n === undefined) return; filtre.nadir = e.target.dataset.n; filtreKaydet(); });
$('#fTip').addEventListener('change', e => { filtre.tip = e.target.value; filtreKaydet(); });
$('#fFav').addEventListener('change', e => { filtre.fav = e.target.checked; filtreKaydet(); });
$('#fSeri').addEventListener('change', e => { filtre.seri = e.target.value; filtreKaydet(); });
function filtreKaydet() { depo.yaz(anahtar('filtre'), filtre); koleksiyonCiz(); }

function koleksiyonCiz() {
  $$('.cip').forEach(c => c.classList.toggle('aktif', c.dataset.n === filtre.nadir));
  const sahip = durum.koleksiyon;
  const liste = katalog.filter(k =>
    (!filtre.nadir || k.nadir === filtre.nadir) && (!filtre.tip || k.tip === filtre.tip) && (!filtre.seri || (k.set || 'temel') === filtre.seri) && (!filtre.fav || favoriler.has(k.id)));
  $('#sayac').textContent = `${katalog.filter(k => sahip[k.id]).length}/${katalog.length}`;
  $('#izgara').innerHTML = liste.map(k => {
    const adet = sahip[k.id] || 0;
    return `<div class="hucre ${adet ? '' : 'yok'}">
      ${adet > 1 ? `<span class="adet">×${adet}</span>` : ''}
      ${adet ? `<button class="vit ${durum.vitrin === k.id ? 'acik' : ''}" data-id="${k.id}" title="Vitrin">🖼</button>` : ''}
      ${adet ? `<button class="yildiz ${favoriler.has(k.id) ? 'acik' : ''}" data-id="${k.id}">⭐</button>` : ''}
      ${kartHtml(k, {acik: true, yok: !adet})}</div>`;
  }).join('') || '<p class="bos-not">Uygun kayıt bulunamadı</p>';
}
$('#izgara').addEventListener('click', e => {
  const b = e.target.closest('.yildiz'); if (!b) return;
  const id = +b.dataset.id;
  favoriler.has(id) ? favoriler.delete(id) : favoriler.add(id);
  koleksiyonCiz();
  api('favori', {kart: id}).then(r => {
    if (r.oyuncu) { durum = r.oyuncu; favoriler = new Set(durum.fav); } else { favoriler.has(id) ? favoriler.delete(id) : favoriler.add(id); }
    koleksiyonCiz();
  });
});
$('#izgara').addEventListener('click', async e => {
  const b = e.target.closest('.vit'); if (!b) return;
  const id = +b.dataset.id;
  const r = await api('vitrin', {kart: durum.vitrin === id ? 0 : id});
  if (r.oyuncu) { durum = r.oyuncu; koleksiyonCiz(); }
});

// ---------- sıralama (hesaplara göre) ----------
async function siralamaCiz() {
  const r = await api('liste');
  let onceki = 0, html = '';
  for (const s of r.satirlar) {
    if (onceki && s.sira > onceki + 1) html += '<div class="ayrac">···</div>';
    onceki = s.sira;
    const en = s.en ? `<img src="${ART(s.en)}" alt="" style="--r:${RENK[s.enNadir]}">` : '<span class="bos"></span>';
    html += `<div class="sira ${s.ben ? 'ben' : ''}"><span class="no">${s.sira}</span>${en}
      <span class="ad" data-p="${esc(s.ad)}"><span>${esc(s.ad)}<small>${s.benzersiz}/${r.toplam} kart</small></span></span>
      <span class="spak rozet">📦 ${s.pak}</span><span class="pn">${s.puan}</span></div>`;
  }
  $('#tablo').innerHTML = html || '<div class="ayrac">—</div>';
}


// ---------- profil ----------
const avatarHtml = (ad, foto, k = '') => {
  const h = [...ad].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 360, 7);
  return foto ? `<img class="avatar ${k}" src="${foto}" alt="">`
    : `<span class="avatar ${k}" style="--av:hsl(${h} 55% 45%)">${esc([...ad][0].toUpperCase())}</span>`;
};
let benFoto = '';
async function ustAvatar() {
  const r = await api('profil', {kullanici: durum.ad});
  benFoto = r.foto || '';
  $('#kisi').innerHTML = avatarHtml(durum.ad, benFoto, 'k') + '<span>' + esc(durum.ad) + '</span>';
}
$('#kisi').addEventListener('click', () => $('#menu button[data-sekme="profil"]').click());
document.addEventListener('click', e => {
  const t = e.target.closest('[data-p]'); if (!t || e.target.closest('button')) return;
  profilAc(t.dataset.p);
});

async function profilAc(ad) {
  const r = await api('profil', {kullanici: ad});
  if (r.hata) return;
  const ben = r.ben;
  $$('#menu button').forEach(x => x.classList.toggle('aktif', ben && x.dataset.sekme === 'profil'));
  for (const s of ['ac', 'koleksiyon', 'arena', 'pazar', 'siralama', 'profil']) $('#s-' + s).hidden = s !== 'profil';
  if (ben) benFoto = r.foto;
  const sahip = katalog.filter(k => r.koleksiyon[k.id]);
  const hucre = (k, ekstra = '') => `<div class="hucre">${ekstra}${kartHtml(k, {acik: true})}</div>`;
  const vit = r.vitrin && kartBul(r.vitrin);
  const favs = r.fav.map(kartBul).filter(Boolean);
  const tarih = r.kayit ? new Date(r.kayit * 1000).toLocaleDateString('tr-TR') : '';
  $('#profil').innerHTML = `
    <div class="p-ust">
      <div class="p-foto ${ben ? '' : 'b'}" id="pFoto">${avatarHtml(r.ad, r.foto)}${ben ? '<span class="kam">📷</span>' : ''}</div>
      <div class="p-bilgi">
        <h2><span id="pAd">${esc(r.ad)}</span></h2>
        ${ben ? `<form id="adForm"><input id="yeniAd" minlength="3" maxlength="16" value="${esc(r.ad)}" placeholder="Kullanıcı adı" required><button class="kucuk">✏️ Adı değiştir</button></form><p id="adHata" class="hata"></p>` : ''}
        <div class="p-sayi">
          <span class="rozet">🏆 ${r.puan}</span><span class="rozet">🃏 ${r.benzersiz}/${r.toplam}</span>
          <span class="rozet">📦 ${r.pak}</span><span class="rozet">🏷 ${r.ilan}</span>${tarih ? `<span class="rozet">📅 ${tarih}</span>` : ''}
          ${ben && r.foto ? '<button id="fotoSil" class="kucuk gri">🗑 Foto</button>' : ''}
        </div>
      </div>
    </div>
    <div class="p-bol"><h3>🖼 Vitrin</h3>
      ${vit ? `<div class="p-vitrin">${hucre(vit)}</div>` : `<div class="p-bos">${ben ? 'Koleksiyonda 🖼 ile kart seç' : '—'}</div>`}</div>
    <div class="p-bol"><h3>⭐ Favoriler</h3>
      ${favs.length ? `<div class="izgara">${favs.map(k => hucre(k)).join('')}</div>` : '<div class="p-bos">—</div>'}</div>
    <div class="p-bol"><h3>🃏 Koleksiyon (${sahip.length})</h3>
      ${sahip.length ? `<div class="izgara">${sahip.map(k => hucre(k, r.koleksiyon[k.id] > 1 ? `<span class="adet">×${r.koleksiyon[k.id]}</span>` : '')).join('')}</div>` : '<div class="p-bos">—</div>'}</div>`;
  if (!ben) return;
  $('#pFoto').onclick = () => $('#fotoDosya').click();
  $('#adForm').onsubmit = async e => {
    e.preventDefault();
    const x = await api('adidegis', {yeni: $('#yeniAd').value});
    alanIsaretle(x);
    if (x.hata) { $('#adHata').textContent = x.hata; return; }
    durum = x.oyuncu; ustGuncelle(); await ustAvatar(); profilAc(durum.ad); bildir(x.mesaj || 'Ad değişti');
  };
  if ($('#fotoSil')) $('#fotoSil').onclick = async () => { await api('foto', {foto: ''}); await ustAvatar(); profilAc(durum.ad); };
}

$('#fotoDosya').addEventListener('change', async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const bmp = await createImageBitmap(f), S = 160, c = document.createElement('canvas');
    c.width = c.height = S;
    const m = Math.min(bmp.width, bmp.height);
    c.getContext('2d').drawImage(bmp, (bmp.width - m) / 2, (bmp.height - m) / 2, m, m, 0, 0, S, S);
    const r = await api('foto', {foto: c.toDataURL('image/jpeg', .82)});
    if (r.hata) { alert(r.hata); return; }
    await ustAvatar(); profilAc(durum.ad);
  } catch { alert('Fotoğraf okunamadı'); }
});
