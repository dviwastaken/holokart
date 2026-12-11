<?php
// Ortak ayarlar ve yardımcılar. Bu klasör web'den erişilemez (inc/.htaccess).
// Kalıcı veri: data/kartlar.json, data/paketler.json (katalog, salt okunur), data/oyuncular.json (hesaplar, koleksiyon, ilanlar)

const VERI = __DIR__ . '/../data/';
const OYUNCULAR = VERI . 'oyuncular.json';
const BASLANGIC_JETON = 500;
const GUNLUK_JETON = 200;
const PAKET_KART = 5;
const GARANTI_HER = 10;      // her 10. paketin son kartı en az "nadir"
const OYUNCU_SINIR = 300;
const ILAN_SINIR = 8;
const AGIRLIK = ['yaygin' => 60, 'seyrek' => 25, 'nadir' => 10, 'epik' => 4, 'efsane' => 1];
const GARANTI_AGIRLIK = ['nadir' => 70, 'epik' => 25, 'efsane' => 5];
const DEGER = ['yaygin' => 1, 'seyrek' => 3, 'nadir' => 8, 'epik' => 20, 'efsane' => 60, 'ozel' => 99999];

// Hata ayrıntısı (dosya yolu) kullanıcıya gösterilmez; sürüm bilgisi gizlenir
ini_set('display_errors', '0');
header_remove('X-Powered-By');

// Güvenlik başlıkları (her sayfada)
header("Content-Security-Policy: default-src 'self'; img-src 'self' data: blob: https://raw.githubusercontent.com; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');

// PHP oturumu: dosyalar data/oturum altında, 30 gün, HttpOnly + SameSite çerez
function oturumBaslat(): void {
    $dizin = VERI . 'oturum';
    if (!is_dir($dizin)) mkdir($dizin, 0700, true);
    ini_set('session.gc_maxlifetime', '2592000');
    ini_set('session.use_strict_mode', '1');
    session_save_path($dizin);
    $https = (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https') || (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off');
    session_set_cookie_params(['lifetime' => 2592000, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
    session_name('pk_oturum');
    session_start();
}

function oturumKapat(): void {
    $_SESSION = [];
    $p = session_get_cookie_params();
    setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
    session_destroy();
}

// JSON cevap ve çıkış
function cikti(array $v, int $kod = 200): void {
    http_response_code($kod);
    echo json_encode($v, JSON_UNESCAPED_UNICODE);
    exit;
}

// Hata cevabı: $alan, arayüzde hangi kutunun işaretleneceğini söyler
function hata(string $mesaj, int $kod = 400, ?string $alan = null, array $ek = []): void {
    $v = ['hata' => $mesaj] + $ek;
    if ($alan) $v['alan'] = $alan;
    cikti($v, $kod);
}

// Salt okunur katalog dosyaları; bozuksa işlem durur
function jsonDosya(string $ad): array {
    static $onbellek = [];
    if (!isset($onbellek[$ad])) {
        $ham = @file_get_contents(VERI . $ad);
        $v = $ham === false ? null : json_decode($ham, true);
        if (!is_array($v)) hata('Veri dosyası okunamadı', 500);
        $onbellek[$ad] = $v;
    }
    return $onbellek[$ad];
}
function kartlar(): array { return jsonDosya('kartlar.json'); }
function paketler(): array { return jsonDosya('paketler.json'); }

// oyuncular.json içeriğini çözer; boş dosya = boş liste, bozuk JSON = null
function coz(string $ham): ?array {
    if (trim($ham) === '') return [];
    $v = json_decode($ham, true);
    return is_array($v) ? $v : null;
}

// Kilitli oku-değiştir-yaz. JSON bozuksa ya da kodlanamazsa dosyaya HİÇ yazılmaz.
function islem(callable $fn) {
    $fp = @fopen(OYUNCULAR, 'c+');
    if (!$fp) hata('Veri dosyası açılamadı', 500);
    flock($fp, LOCK_EX);
    $ham = (string)stream_get_contents($fp);
    $veri = coz($ham);
    if ($veri === null) {
        flock($fp, LOCK_UN);
        fclose($fp);
        hata('Veri dosyası okunamadı', 500);
    }
    try {
        $sonuc = $fn($veri);
        $json = json_encode($veri, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
        if ($json === false) hata('Veri kaydedilemedi', 500);
        ftruncate($fp, 0);
        rewind($fp);
        // Yazma yarıda kalırsa (disk dolu vb.) eski içerik geri konur; dosya yarım kalmasın
        if (fwrite($fp, $json) !== strlen($json) || !fflush($fp)) {
            ftruncate($fp, 0);
            rewind($fp);
            fwrite($fp, $ham);
            fflush($fp);
            hata('Veri kaydedilemedi', 500);
        }
    } finally {
        flock($fp, LOCK_UN);
        fclose($fp);
    }
    return $sonuc;
}

// Salt okuma (paylaşımlı kilit)
function oku(): array {
    if (!is_file(OYUNCULAR)) return [];
    $fp = @fopen(OYUNCULAR, 'r');
    if (!$fp) hata('Veri dosyası açılamadı', 500);
    flock($fp, LOCK_SH);
    $veri = coz(stream_get_contents($fp));
    flock($fp, LOCK_UN);
    fclose($fp);
    if ($veri === null) hata('Veri dosyası okunamadı', 500);
    return $veri;
}

// ---- doğrulama ----
function anahtar(string $ad): string {
    return function_exists('mb_strtolower') ? mb_strtolower($ad, 'UTF-8') : strtolower($ad);
}

function adGecerli(string $ad): bool {
    $uzunluk = preg_match_all('/./u', $ad);
    return $uzunluk >= 3 && $uzunluk <= 16 && preg_match('/^[\p{L}\p{N}_-]+( [\p{L}\p{N}_-]+)*$/u', $ad) === 1;
}

// Yalnızca rakamlardan oluşan, aralık içindeki tam sayı; değilse null
function tamSayi($v, int $min, int $max): ?int {
    $s = trim((string)$v);
    if (!preg_match('/^\d{1,9}$/', $s)) return null;
    $n = (int)$s;
    return ($n >= $min && $n <= $max) ? $n : null;
}

// Şifre değişince eski oturumlar geçersiz olsun diye oturuma yazılan parmak izi
function kimlik(array $o): string {
    return substr(hash('sha256', ($o['kayit'] ?? 0) . '|' . ($o['sifre'] ?? '')), 0, 16);
}

function kartVar(int $id): bool {
    foreach (kartlar() as $k) if ($k['id'] === $id) return true;
    return false;
}

function paketBul(string $id): ?array {
    foreach (paketler() as $p) if ($p['id'] === $id) return $p;
    return null;
}

function agirlikliSec(array $havuz, array $agirlik): array {
    $uygun = array_values(array_filter($havuz, fn($k) => isset($agirlik[$k['nadir']])));
    if (!$uygun) { $uygun = $havuz; $agirlik = array_fill_keys(array_keys(DEGER), 1); }
    $toplam = 0;
    foreach ($uygun as $k) $toplam += $agirlik[$k['nadir']];
    $r = random_int(1, $toplam);
    foreach ($uygun as $k) {
        $r -= $agirlik[$k['nadir']];
        if ($r <= 0) return $k;
    }
    return $uygun[0];
}

function puan(array $o): int {
    $p = 0;
    foreach (kartlar() as $k) if (!empty($o['koleksiyon'][$k['id']])) $p += DEGER[$k['nadir']] ?? 0;
    return $p;
}

// Oyuncu kaydının tarayıcıya giden kısmı (şifre hash'i asla gitmez)
function acik(array $o): array {
    return [
        'ad' => $o['ad'],
        'jeton' => $o['jeton'],
        'koleksiyon' => (object)$o['koleksiyon'],
        'pakSayisi' => $o['pakSayisi'],
        'gunlukHazir' => time() - $o['sonGunluk'] >= 86400,
        'garantiKalan' => GARANTI_HER - ($o['pakSayisi'] % GARANTI_HER),
        'vitrin' => $o['vitrin'] ?? 0,
        'fav' => $o['fav'] ?? [],
        'bekleyen' => $o['bekleyen'] ?? null,
        'bekleyenPaket' => $o['bekleyenPaket'] ?? 'temel',
        'envanter' => (object)($o['envanter'] ?? []),
        'arena' => Arena::ozet($o),
    ];
}

require_once __DIR__ . '/duel.php';
require_once __DIR__ . '/arena.php';
