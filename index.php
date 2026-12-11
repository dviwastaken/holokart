<?php
// Tek sayfa. Oturum kontrolü sunucuda yapılır: girişsiz ziyaretçiye oyun arayüzü hiç gönderilmez.
require __DIR__ . '/inc/ortak.php';
header('Content-Type: text/html; charset=utf-8');

oturumBaslat();
$girisli = false;
if (isset($_SESSION['k'])) {
    $o = oku()[$_SESSION['k']] ?? null;
    $girisli = $o && ($_SESSION['h'] ?? '') === kimlik($o);
}
session_write_close();

// Dosya değişince tarayıcı önbelleği yenilensin
$v = max(array_map('filemtime', [__FILE__, __DIR__ . '/app.js', __DIR__ . '/style.css', __DIR__ . '/hareket.js', __DIR__ . '/giris.js', __DIR__ . '/tema.js', __DIR__ . '/arena.js', __DIR__ . '/arena.css']));
?>
<!doctype html>
<html lang="tr">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Holokart</title>
<link rel="icon" href="logo.svg" type="image/svg+xml">
<script src="tema.js?v=<?= $v ?>"></script>
<link rel="stylesheet" href="style.css?v=<?= $v ?>">
<link rel="stylesheet" href="arena.css?v=<?= $v ?>">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@600;700;800&display=swap">
</head>
<body>
<header>
  <a class="marka" href="./"><img src="logo.svg" alt="" class="logo"><span>Holokart</span></a>
<?php if ($girisli): ?>
  <nav id="menu" hidden>
    <button data-sekme="ac" class="aktif"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 8l9-5 9 5v8l-9 5-9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/></svg><span>Paket</span></button>
    <button data-sekme="koleksiyon"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="12" height="16" rx="1.5"/><path d="M8 3h11a2 2 0 0 1 2 2v13"/></svg><span>Koleksiyon</span></button>
    <button data-sekme="arena"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 4l5.5-1-1 5.5-9 9-3-3zM6 15l-3 3 3 3 3-3M4 20l2 2"/></svg><span>Arena</span></button>
    <button data-sekme="pazar"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8h15l-3-3M20 16H5l3 3"/></svg><span>Pazar</span></button>
    <button data-sekme="siralama"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20v-8M12 20V4M19 20v-5"/></svg><span>Sıralama</span></button>
    <button data-sekme="profil"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 4-6 8-6s8 2 8 6"/></svg><span>Profil</span></button>
  </nav>
  <div id="ust" hidden>
    <span class="jeton"><i class="coin"></i><b id="jeton">0</b></span>
    <button id="gunluk" class="kucuk">+200</button>
    <button id="kisi" class="kucuk gri"></button>
    <button id="temaBtn" class="kucuk gri" title="Tema" type="button"></button>
    <button id="sifreBtn" class="kucuk gri" title="Şifre"><svg viewBox="0 0 24 24"><circle cx="8" cy="15" r="4"/><path d="M11 12l9-9M16 7l3 3"/></svg></button>
    <button id="cikis" class="kucuk gri" title="Çıkış"><svg viewBox="0 0 24 24"><path d="M10 4H5v16h5M15 8l4 4-4 4M19 12H9"/></svg></button>
  </div>
<?php else: ?>
  <div id="ust"><button id="temaBtn" class="kucuk gri" title="Tema" type="button"></button></div>
<?php endif; ?>
</header>

<?php if (!$girisli): ?>
<div id="giris" class="kutu">
  <div class="sek">
    <button type="button" data-m="giris" class="aktif">Giriş</button>
    <button type="button" data-m="kayit">Kayıt</button>
  </div>
  <form id="form" novalidate>
    <input id="kad" name="kullanici" minlength="3" maxlength="16" pattern="[\p{L}\p{N}_\- ]{3,16}" placeholder="Kullanıcı adı" autocomplete="username" required>
    <input id="sifre" name="sifre" type="password" minlength="6" maxlength="72" placeholder="Şifre" autocomplete="current-password" required>
    <button id="gonder">Giriş</button>
    <p id="hata" class="hata" role="alert"></p>
  </form>
</div>
<script src="giris.js?v=<?= $v ?>"></script>
<?php else: ?>
<main id="oyun" hidden>
  <section id="s-ac">
    <button id="geri" class="kucuk gri" hidden>‹</button>
    <div id="raf" class="raf" hidden></div>
    <div id="sahne" hidden>
      <div id="kartlar" class="alan" hidden></div>
    </div>
    <p id="ipucu" class="ipucu"></p>
    <button id="hepsi" class="kucuk gri" hidden>Hepsini aç</button>
    <button id="tamam" hidden>Tamam ✓</button>
    <div id="garanti" class="rozet"></div>
  </section>

  <section id="s-koleksiyon" hidden>
    <div class="filtre">
      <div id="fNadir" class="cipler"></div>
      <select id="fSeri"></select>
      <select id="fTip"></select>
      <label class="fav"><input type="checkbox" id="fFav"> ⭐</label>
      <span id="sayac" class="rozet"></span>
    </div>
    <div id="izgara" class="izgara"></div>
  </section>

  <section id="s-pazar" hidden>
    <div class="filtre">
      <div id="pFiltre" class="cipler"></div>
      <button id="ilanAc" class="kucuk">＋ İlan</button>
    </div>
    <p id="pHata" class="hata"></p>
    <div id="pIzgara" class="izgara ilanlar"></div>
  </section>

  <section id="s-arena" hidden>
    <div id="arena"></div>
  </section>

  <section id="s-siralama" hidden>
    <div id="tablo" class="tablo"></div>
  </section>
  <section id="s-profil" hidden>
    <div id="profil" class="profil"></div>
  </section>
</main>
<?php endif; ?>

<footer>
  <a class="marka" href="./"><img src="logo.svg" alt="" class="logo"><span>Holokart</span></a>
  <small>© 2026</small>
</footer>

<?php if ($girisli): ?>
<div id="ilanKutu" hidden>
  <div class="ilan-ic">
    <button id="ilanKapat" class="kucuk gri">✕</button>
    <div id="ilanTur" class="sek"><button type="button" data-t="sat" class="aktif">Sat</button><button type="button" data-t="takas">Takas</button></div>
    <div class="takasBar">
      <button type="button" id="slotBen" class="slot"></button>
      <div id="orta" class="orta"></div>
      <button type="button" id="slotIst" class="slot" hidden></button>
    </div>
    <div id="secici" hidden>
      <div class="s-ust"><input id="seAra" type="search" placeholder="🔍" autocomplete="off"><div id="seNadir" class="cipler"></div></div>
      <div id="seIzgara" class="izgara secgrid"></div>
    </div>
    <p id="ilanHata" class="hata" role="alert"></p>
    <button id="ilanVer" disabled>Yayınla</button>
  </div>
</div>

<div id="buyuk" hidden><div class="b-kart"></div></div>

<input id="fotoDosya" type="file" accept="image/*" hidden>
<dialog id="sifreDlg">
  <form id="sifreForm" class="kutu">
    <input id="sEski" type="password" placeholder="Eski şifre" autocomplete="current-password" required>
    <input id="sYeni" type="password" placeholder="Yeni şifre" autocomplete="new-password" minlength="6" maxlength="72" required>
    <p id="sHata" class="hata" role="alert"></p>
    <div><button>Kaydet</button> <button type="button" id="sIptal" class="gri">Vazgeç</button></div>
  </form>
</dialog>
<div id="tost" role="status" aria-live="polite"></div>
<script src="app.js?v=<?= $v ?>"></script>
<script src="arena.js?v=<?= $v ?>"></script>
<script src="hareket.js?v=<?= $v ?>"></script>
<?php endif; ?>
</body>
</html>
