<?php
// Demo verisini sıfırlar: php inc/tohum.php
// Yalnızca komut satırından çalışır. Tüm hesaplar sentetiktir.
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require __DIR__ . '/ortak.php';

$simdi = time();
$id = fn() => bin2hex(random_bytes(4));
$oyuncu = fn(string $ad, string $sifre, int $jeton, array $kol, array $ilan, int $pak) => [
    'ad' => $ad, 'sifre' => password_hash($sifre, PASSWORD_DEFAULT), 'kayit' => $simdi - rand(86400, 864000),
    'jeton' => $jeton, 'koleksiyon' => $kol, 'pakSayisi' => $pak, 'sonGunluk' => 0,
    'hatali' => 0, 'kilit' => 0, 'bekleyen' => null, 'ilanlar' => $ilan,
];

$v = [
    'demo' => $oyuncu('demo', 'demo1234', 1500,
        [10 => 3, 43 => 2, 66 => 1, 37 => 2, 131 => 1, 228 => 1, 220 => 2], [], 6),
    'ayse' => $oyuncu('ayse', 'ornek-sifre-1', 820,
        [16 => 2, 19 => 1, 124 => 1, 3 => 1], [
            ['id' => $id(), 'kart' => 478, 't' => $simdi - 7200, 'tur' => 'sat', 'fiyat' => 240],
            ['id' => $id(), 'kart' => 425, 't' => $simdi - 3600, 'tur' => 'takas', 'istenen' => 131],
        ], 9),
    'mert' => $oyuncu('mert', 'ornek-sifre-2', 300,
        [41 => 2, 129 => 3, 246 => 1, 444 => 1], [
            ['id' => $id(), 'kart' => 229, 't' => $simdi - 5400, 'tur' => 'sat', 'fiyat' => 180],
            ['id' => $id(), 'kart' => 471, 't' => $simdi - 1800, 'tur' => 'sat', 'fiyat' => 650],
        ], 4),
    'zeynep' => $oyuncu('zeynep', 'ornek-sifre-3', 2100,
        [376 => 1, 477 => 1, 10 => 1, 43 => 1], [], 14),
];
$v['zeynep']['vitrin'] = 376;

file_put_contents(OYUNCULAR, json_encode($v, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE), LOCK_EX);
echo "Demo verisi yazıldı: " . count($v) . " oyuncu\n";
