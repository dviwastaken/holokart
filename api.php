<?php
// Tüm veri işlemleri buradan geçer: POST a=<eylem>
// islem() içindeki hata() çağrısı değişikliği YAZMADAN keser; return edilen değer yazıldıktan sonra döner.
require __DIR__ . '/inc/ortak.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

if ($_SERVER['REQUEST_METHOD'] !== 'POST') hata('POST gerekli', 405);
// Başka siteden gönderilen istekleri reddet
$og = $_SERVER['HTTP_ORIGIN'] ?? '';
if ($og !== '' && parse_url($og, PHP_URL_HOST) . (parse_url($og, PHP_URL_PORT) ? ':' . parse_url($og, PHP_URL_PORT) : '') !== ($_SERVER['HTTP_HOST'] ?? '')) hata('Yasak', 403);

oturumBaslat();
$P = array_filter($_POST, 'is_string');   // dizi gönderilen alanlar (ad[]=x) yok sayılır
$a = (string)($P['a'] ?? '');
$metin = fn(string $alan) => trim((string)($P[$alan] ?? ''));

// ================= herkese açık =================
if ($a === 'kartlar') cikti(['kartlar' => kartlar(), 'paketler' => paketler()]);

if ($a === 'kayit' || $a === 'giris') {
    $ad = $metin('kullanici');
    $sifre = (string)($P['sifre'] ?? '');
    if ($ad === '') hata('Kullanıcı adı boş olamaz', 400, 'kad');
    if ($sifre === '') hata('Şifre boş olamaz', 400, 'sifre');
}

// CREATE (hesap): şifre password_hash ile saklanır
if ($a === 'kayit') {
    if (!adGecerli($ad)) hata('Kullanıcı adı: 3-16 karakter; harf, rakam, _ - boşluk', 400, 'kad');
    if (strlen($sifre) < 6 || strlen($sifre) > 72) hata('Şifre: 6-72 karakter', 400, 'sifre');
    $k = anahtar($ad);
    $hash = password_hash($sifre, PASSWORD_DEFAULT);
    $o = islem(function (array &$v) use ($ad, $k, $hash) {
        if (isset($v[$k])) hata('Bu kullanıcı adı alınmış', 409, 'kad');
        if (count($v) >= OYUNCU_SINIR) hata('Oyuncu sınırı doldu', 503);
        $v[$k] = [
            'ad' => $ad, 'sifre' => $hash, 'kayit' => time(), 'jeton' => BASLANGIC_JETON,
            'koleksiyon' => [], 'pakSayisi' => 0, 'sonGunluk' => 0, 'hatali' => 0, 'kilit' => 0, 'bekleyen' => null,
        ];
        return $v[$k];
    });
    session_regenerate_id(true);
    $_SESSION['k'] = $k;
    $_SESSION['h'] = kimlik($o);
    cikti(['oyuncu' => acik($o)]);
}

// Giriş: password_verify; 5 yanlışta 1 dk kilit (sayaç kaydedilir)
if ($a === 'giris') {
    $k = anahtar($ad);
    $r = islem(function (array &$v) use ($k, $sifre) {
        if (!isset($v[$k]) || empty($v[$k]['sifre'])) {
            password_verify($sifre, '$2y$12$JfJtNgbwfLBC5ynbI3bRW.K3/I.thPPphDPj0Lqss7selZUZX1r3G'); // yanıt süresi adın var olup olmadığını ele vermesin
            hata('Kullanıcı adı veya şifre yanlış', 401);
        }
        $o = &$v[$k];
        if (($o['kilit'] ?? 0) > time()) hata('Çok fazla deneme, 1 dk bekle', 429);
        if (!password_verify($sifre, $o['sifre'])) {
            $o['hatali'] = ($o['hatali'] ?? 0) + 1;
            if ($o['hatali'] >= 5) { $o['kilit'] = time() + 60; $o['hatali'] = 0; }
            return null;   // sayaç yazılsın, sonra hata
        }
        $o['hatali'] = 0;
        return $o;
    });
    if (!$r) hata('Kullanıcı adı veya şifre yanlış', 401); // alan işaretlenmez: adın var olduğu belli olmasın
    session_regenerate_id(true);
    $_SESSION['k'] = $k;
    $_SESSION['h'] = kimlik($r);
    cikti(['oyuncu' => acik($r)]);
}

if ($a === 'cikis') {
    oturumKapat();
    cikti(['tamam' => true]);
}

// ================= giriş gerekli =================
$benK = $_SESSION['k'] ?? null;
if (!$benK) hata('Giriş gerekli', 401);

// Oturumdaki kullanıcı hâlâ var mı, şifresi değişmedi mi?
function ben(array &$v): array {
    global $benK;
    if (!isset($v[$benK]) || ($_SESSION['h'] ?? '') !== kimlik($v[$benK])) {
        oturumKapat();
        hata('Giriş gerekli', 401);
    }
    return $v[$benK];
}
$tumu = oku();
ben($tumu);

// Pazardaki ilan kimliği "oyuncuAnahtarı|ilanId" biçiminde
function ilanKimlik(string $id): array {
    return array_pad(explode('|', $id, 2), 2, '');
}

if ($a === 'ben') cikti(['oyuncu' => acik($tumu[$benK])]);

if ($a === 'gunluk') {
    $r = islem(function (array &$v) use ($benK) {
        ben($v);
        $o = &$v[$benK];
        if (time() - $o['sonGunluk'] < 86400) hata('Günlük ödül henüz hazır değil', 409);
        $o['jeton'] += GUNLUK_JETON;
        $o['sonGunluk'] = time();
        return acik($o);
    });
    cikti(['oyuncu' => $r]);
}

if ($a === 'liste') {
    $satirlar = [];
    foreach ($tumu as $key => $o) {
        $en = null;
        foreach (kartlar() as $k) {
            if (empty($o['koleksiyon'][$k['id']])) continue;
            if (!$en || DEGER[$k['nadir']] > DEGER[$en['nadir']] || (DEGER[$k['nadir']] === DEGER[$en['nadir']] && $k['hp'] > $en['hp'])) $en = $k;
        }
        $satirlar[] = [
            'ad' => $o['ad'], 'benzersiz' => count($o['koleksiyon']), 'puan' => puan($o), 'pak' => $o['pakSayisi'],
            'en' => $en['id'] ?? null, 'enNadir' => $en['nadir'] ?? null, 'ben' => (string)$key === $benK,   // (string): "198431" gibi adlar PHP'de int anahtar olur
        ];
    }
    usort($satirlar, fn($x, $y) => [$y['puan'], $y['benzersiz'], $x['ad']] <=> [$x['puan'], $x['benzersiz'], $y['ad']]);
    foreach ($satirlar as $i => &$s) $s['sira'] = $i + 1;
    unset($s);
    $ilk = array_slice($satirlar, 0, 20);
    foreach ($satirlar as $s) if ($s['ben'] && $s['sira'] > 20) $ilk[] = $s;
    cikti(['satirlar' => $ilk, 'toplam' => count(kartlar()), 'oyuncuSayisi' => count($satirlar)]);
}

if ($a === 'profil') {
    $k = anahtar($metin('kullanici'));
    if (!isset($tumu[$k])) hata('Oyuncu bulunamadı', 404);
    $o = $tumu[$k];
    $sahip = fn($id) => ($o['koleksiyon'][$id] ?? 0) > 0;
    cikti([
        'ad' => $o['ad'], 'foto' => $o['foto'] ?? '', 'vitrin' => $sahip($o['vitrin'] ?? 0) ? $o['vitrin'] : 0,
        'fav' => array_values(array_filter($o['fav'] ?? [], $sahip)), 'koleksiyon' => (object)$o['koleksiyon'],
        'puan' => puan($o), 'benzersiz' => count($o['koleksiyon']), 'toplam' => count(kartlar()),
        'pak' => $o['pakSayisi'], 'kayit' => $o['kayit'] ?? 0, 'ilan' => count($o['ilanlar'] ?? []), 'ben' => $k === $benK,
    ]);
}

if ($a === 'foto') {
    $f = (string)($P['foto'] ?? '');
    if (strlen($f) > 40000) hata('Fotoğraf: en fazla 40 KB', 400);   // boyut önce: dev girdide regex çalışmasın
    if ($f !== '' && !preg_match('#^data:image/jpeg;base64,[A-Za-z0-9+/=]+$#', $f)) hata('Fotoğraf: yalnızca JPEG', 400);
    islem(function (array &$v) use ($benK, $f) {
        ben($v);
        if ($f !== '') $v[$benK]['foto'] = $f; else unset($v[$benK]['foto']);
    });
    cikti(['tamam' => true]);
}

if ($a === 'vitrin') {
    $id = tamSayi($P['kart'] ?? '', 0, 99999);
    if ($id === null) hata('Kart: geçersiz', 400);
    $r = islem(function (array &$v) use ($benK, $id) {
        ben($v);
        $o = &$v[$benK];
        if ($id && ($o['koleksiyon'][$id] ?? 0) < 1) hata('Bu kart sende yok', 409);
        $o['vitrin'] = $id;
        return acik($o);
    });
    cikti(['oyuncu' => $r]);
}

if ($a === 'favori') {
    $id = tamSayi($P['kart'] ?? '', 1, 99999);
    if ($id === null || !kartVar($id)) hata('Kart: geçersiz', 400);
    $r = islem(function (array &$v) use ($benK, $id) {
        ben($v);
        $o = &$v[$benK];
        $fav = $o['fav'] ?? [];
        $n = array_search($id, $fav, true);
        if ($n !== false) array_splice($fav, $n, 1);
        else {
            if (($o['koleksiyon'][$id] ?? 0) < 1) hata('Bu kart sende yok', 409);
            if (count($fav) >= 24) hata('En fazla 24 favori', 409);
            $fav[] = $id;
        }
        $o['fav'] = $fav;
        return acik($o);
    });
    cikti(['oyuncu' => $r]);
}

if ($a === 'adidegis') {
    $ad = $metin('yeni');
    if ($ad === '') hata('Kullanıcı adı boş olamaz', 400, 'yeniAd');
    if (!adGecerli($ad)) hata('Kullanıcı adı: 3-16 karakter; harf, rakam, _ - boşluk', 400, 'yeniAd');
    $yk = anahtar($ad);
    $o = islem(function (array &$v) use ($benK, $yk, $ad) {
        ben($v);
        if ($yk !== $benK && isset($v[$yk])) hata('Bu kullanıcı adı alınmış', 409, 'yeniAd');
        $v[$benK]['ad'] = $ad;
        if ($yk !== $benK) { $v[$yk] = $v[$benK]; unset($v[$benK]); }
        return $v[$yk];
    });
    session_regenerate_id(true);
    $_SESSION['k'] = $yk;
    cikti(['oyuncu' => acik($o), 'mesaj' => 'Ad değişti']);
}

if ($a === 'sifredegis') {
    $eski = (string)($P['eski'] ?? '');
    $yeni = (string)($P['yeni'] ?? '');
    if ($eski === '') hata('Eski şifre boş olamaz', 400, 'sEski');
    if (strlen($yeni) < 6 || strlen($yeni) > 72) hata('Yeni şifre: 6-72 karakter', 400, 'sYeni');
    $hash = password_hash($yeni, PASSWORD_DEFAULT);
    $o = islem(function (array &$v) use ($benK, $eski, $hash) {
        ben($v);
        $o = &$v[$benK];
        if (($o['kilit'] ?? 0) > time()) hata('Çok fazla deneme, 1 dk bekle', 429);
        if (!password_verify($eski, $o['sifre'])) {
            $o['hatali'] = ($o['hatali'] ?? 0) + 1;
            if ($o['hatali'] >= 5) { $o['kilit'] = time() + 60; $o['hatali'] = 0; }
            return null;
        }
        $o['sifre'] = $hash;
        $o['hatali'] = 0;
        return $o;
    });
    if (!$o) hata('Eski şifre yanlış', 401, 'sEski');
    session_regenerate_id(true);
    $_SESSION['h'] = kimlik($o);
    cikti(['tamam' => true, 'mesaj' => 'Şifre değişti']);
}

// ================= PAZAR İLANI — CRUD =================

// READ: tüm ilanlar, en yeni önce
if ($a === 'pazar') {
    $out = [];
    foreach ($tumu as $key => $o)
        foreach (($o['ilanlar'] ?? []) as $i)
            $out[] = [
                'id' => $key . '|' . $i['id'], 'satici' => $o['ad'], 'kart' => $i['kart'], 'tur' => $i['tur'],
                'fiyat' => $i['fiyat'] ?? null, 'istenen' => $i['istenen'] ?? null, 't' => $i['t'],
                'guncel' => $i['guncel'] ?? null, 'benim' => (string)$key === $benK,
            ];
    usort($out, fn($x, $y) => $y['t'] <=> $x['t']);
    cikti(['ilanlar' => array_slice($out, 0, 300)]);
}

// İlan alanlarını doğrular: tür + fiyat ya da istenen kart
function ilanAlanlari(array $P, int $kart): array {
    $tur = (string)($P['tur'] ?? '');
    if ($tur === 'sat') {
        $fiyat = tamSayi($P['fiyat'] ?? '', 1, 99999);
        if ($fiyat === null) hata('Fiyat: 1-99999 arası tam sayı', 400, 'fiyat');
        return ['tur' => 'sat', 'fiyat' => $fiyat];
    }
    if ($tur === 'takas') {
        $ist = tamSayi($P['istenen'] ?? '', 1, 99999);
        if ($ist === null || !kartVar($ist)) hata('İstenen kart: seçilmedi', 400, 'istenen');
        if ($ist === $kart) hata('İstenen kart: verilen kartla aynı olamaz', 400, 'istenen');
        return ['tur' => 'takas', 'istenen' => $ist];
    }
    hata('Tür: sat veya takas', 400, 'tur');
    return [];
}

// CREATE: kart ilan süresince emanete alınır
if ($a === 'ilanver') {
    $kart = tamSayi($P['kart'] ?? '', 1, 99999);
    if ($kart === null || !kartVar($kart)) hata('Kart: seçilmedi', 400, 'kart');
    $alan = ilanAlanlari($P, $kart);
    $r = islem(function (array &$v) use ($benK, $kart, $alan) {
        ben($v);
        $o = &$v[$benK];
        if (count($o['ilanlar'] ?? []) >= ILAN_SINIR) hata('En fazla ' . ILAN_SINIR . ' ilan', 409);
        if (($o['koleksiyon'][$kart] ?? 0) < 1) hata('Bu kart sende yok', 409, 'kart');
        if (--$o['koleksiyon'][$kart] <= 0) unset($o['koleksiyon'][$kart]);
        $o['ilanlar'][] = ['id' => bin2hex(random_bytes(4)), 'kart' => $kart, 't' => time()] + $alan;
        return acik($o);
    });
    cikti(['oyuncu' => $r, 'mesaj' => 'İlan yayınlandı']);
}

// UPDATE: yalnızca kendi ilanı; aynı id kalır, kart değişmez, kopya oluşmaz
if ($a === 'ilanguncelle') {
    [$sk, $iid] = ilanKimlik((string)($P['id'] ?? ''));
    if ($sk !== $benK) hata('Bu ilan senin değil', 403);
    $r = islem(function (array &$v) use ($benK, $iid, $P) {
        ben($v);
        $o = &$v[$benK];
        foreach (($o['ilanlar'] ?? []) as $n => $i) {
            if ($i['id'] !== $iid) continue;
            $alan = ilanAlanlari($P, $i['kart']);
            unset($i['fiyat'], $i['istenen']);
            $o['ilanlar'][$n] = array_merge($i, $alan, ['guncel' => time()]);
            return acik($o);
        }
        hata('İlan bulunamadı', 404);
    });
    cikti(['oyuncu' => $r, 'mesaj' => 'İlan güncellendi']);
}

// DELETE: ilan kaldırılır, kart sahibine döner
if ($a === 'iptal') {
    [$sk, $iid] = ilanKimlik((string)($P['id'] ?? ''));
    if ($sk !== $benK) hata('Bu ilan senin değil', 403);
    $r = islem(function (array &$v) use ($benK, $iid) {
        ben($v);
        $o = &$v[$benK];
        foreach (($o['ilanlar'] ?? []) as $n => $i) {
            if ($i['id'] !== $iid) continue;
            $o['koleksiyon'][$i['kart']] = ($o['koleksiyon'][$i['kart']] ?? 0) + 1;
            array_splice($o['ilanlar'], $n, 1);
            return acik($o);
        }
        hata('İlan bulunamadı', 404);
    });
    cikti(['oyuncu' => $r, 'mesaj' => 'İlan silindi']);
}

// Başka oyuncunun ilanını satın al / takas et
if ($a === 'al') {
    [$sk, $iid] = ilanKimlik((string)($P['id'] ?? ''));
    if ($sk === $benK) hata('Kendi ilanını alamazsın', 409);
    $r = islem(function (array &$v) use ($benK, $sk, $iid) {
        ben($v);
        if (!isset($v[$sk])) hata('İlan bulunamadı', 404);
        $b = &$v[$benK];
        $s = &$v[$sk];
        $idx = null;
        foreach (($s['ilanlar'] ?? []) as $n => $i) if ($i['id'] === $iid) { $idx = $n; $il = $i; }
        if ($idx === null) hata('İlan bulunamadı', 404);
        if ($il['tur'] === 'sat') {
            if ($b['jeton'] < $il['fiyat']) hata('Jeton yetmiyor', 402);
            $b['jeton'] -= $il['fiyat'];
            $s['jeton'] += $il['fiyat'];
        } else {
            $ist = $il['istenen'];
            if (($b['koleksiyon'][$ist] ?? 0) < 1) hata('İstenen kart sende yok', 402);
            if (--$b['koleksiyon'][$ist] <= 0) unset($b['koleksiyon'][$ist]);
            $s['koleksiyon'][$ist] = ($s['koleksiyon'][$ist] ?? 0) + 1;
        }
        $b['koleksiyon'][$il['kart']] = ($b['koleksiyon'][$il['kart']] ?? 0) + 1;
        array_splice($s['ilanlar'], $idx, 1);
        return acik($b);
    });
    cikti(['oyuncu' => $r, 'mesaj' => 'Kart alındı']);
}

// ================= paketler =================
if ($a === 'satinal') {
    $p = paketBul($metin('paket'));
    if (!$p) hata('Paket: geçersiz', 400);
    $r = islem(function (array &$v) use ($benK, $p) {
        ben($v);
        $o = &$v[$benK];
        if ($o['jeton'] < $p['fiyat']) hata('Jeton yetmiyor', 402);
        $o['jeton'] -= $p['fiyat'];
        $o['envanter'][$p['id']] = ($o['envanter'][$p['id']] ?? 0) + 1;
        return acik($o);
    });
    cikti(['oyuncu' => $r]);
}

if ($a === 'ac') {
    $p = paketBul($metin('paket'));
    if (!$p) hata('Paket: geçersiz', 400);
    $adet = tamSayi($P['adet'] ?? '1', 1, 10) ?? 1;
    $havuz = array_values(array_filter(kartlar(), fn($k) => ($k['set'] ?? 'temel') === $p['id']));
    if (!$havuz) hata('Bu pakette kart yok', 500);   // boş havuzda random_int(1, 0) hata verirdi
    $r = islem(function (array &$v) use ($benK, $p, $havuz, $adet) {
        ben($v);
        $o = &$v[$benK];
        // Önceki paket onaylanmadıysa yeni paket açılmaz, aynı kartlar geri döner
        if (!empty($o['bekleyen'])) hata('bekleyen', 409, null, ['kartlar' => $o['bekleyen'], 'oyuncu' => acik($o)]);
        if (($o['envanter'][$p['id']] ?? 0) < 1) hata('Bu paketten yok', 402);
        $n = min($adet, $o['envanter'][$p['id']]);
        $o['envanter'][$p['id']] -= $n;
        $garanti = false;
        $cekilen = [];
        for ($j = 0; $j < $n; $j++) {
            $o['pakSayisi']++;
            $g = $o['pakSayisi'] % GARANTI_HER === 0;
            $garanti = $garanti || $g;
            for ($i = 0; $i < PAKET_KART; $i++) {
                $ag = $p['agirlik'];
                if ($i === PAKET_KART - 1) $ag = $g ? GARANTI_AGIRLIK : $p['son'];
                $k = agirlikliSec($havuz, $ag);
                $yeni = empty($o['koleksiyon'][$k['id']]);
                $o['koleksiyon'][$k['id']] = ($o['koleksiyon'][$k['id']] ?? 0) + 1;
                $cekilen[] = $k + ['yeni' => $yeni];
            }
        }
        $o['bekleyen'] = $cekilen;
        $o['bekleyenPaket'] = $p['id'];
        return ['kartlar' => $cekilen, 'oyuncu' => acik($o), 'garanti' => $garanti];
    });
    cikti($r);
}

if ($a === 'tamam') {
    $r = islem(function (array &$v) use ($benK) {
        ben($v);
        $v[$benK]['bekleyen'] = null;
        return acik($v[$benK]);
    });
    cikti(['oyuncu' => $r]);
}

// ================= ARENA (düello) =================
// Kurallar inc/duel.php, maç yönetimi inc/arena.php. DuelHata fırlarsa hiçbir şey yazılmaz.
if ($a === 'arena_izle') {
    try { cikti(Arena::izle($benK, $P)); }
    catch (DuelHata $e) { hata($e->getMessage(), $e->kod); }
}
if (strncmp($a, 'arena_', 6) === 0) {
    try {
        $r = islem(function (array &$v) use ($benK, $a, $P) {
            ben($v);
            $o = &$v[$benK];
            return Arena::eylem($v, $o, $benK, $a, $P) + ['oyuncu' => acik($o)];
        });
    } catch (DuelHata $e) { hata($e->getMessage(), $e->kod); }
    cikti($r);
}

hata('Bilinmeyen işlem', 400);
