<?php
// Holokart Arena kuralları: 30 kartlık deste, 7 kart el, hasar kapışması (PTCG'den esinli, sadeleştirilmiş).
// Tüm kurallar sunucuda; tarayıcı yalnızca görünümü çizer ve eylem gönderir.
// Maç durumu bir dizidir (data/maclar/<id>.json); gizli bilgi (rakibin eli, deste sırası) gorunum() ile süzülür.

class DuelHata extends Exception {
    public int $kod;
    public function __construct(string $mesaj, int $kod = 400) { parent::__construct($mesaj); $this->kod = $kod; }
}

final class Duel {
    const DESTE = 30, EL = 7, BANK = 3, KAZAN = 3, EL_MAX = 10, MIN_TEMEL = 8, KOPYA = 3;
    const ZAYIF = ['ot' => 'ateş', 'ateş' => 'su', 'su' => 'elektrik', 'elektrik' => 'kaya', 'psişik' => 'karanlık', 'normal' => 'dövüş', 'dövüş' => 'psişik',
        'hayalet' => 'karanlık', 'ejderha' => 'ejderha', 'zehir' => 'psişik', 'karanlık' => 'dövüş', 'kaya' => 'su', 'buz' => 'ateş'];
    const MALIYET = ['yaygin' => 1, 'seyrek' => 1, 'nadir' => 2, 'epik' => 2, 'efsane' => 3, 'ozel' => 3];
    // Özel kart (Teto) koleksiyonda 99999 HP görünür; Arena'da dengeli bir değerle oynanır.
    const OZEL = [1000 => ['hp' => 160, 'asama' => 'Temel']];
    const ASAMA = ['Temel' => 0, '1. Aşama' => 1, '2. Aşama' => 2];

    private static array $harita = [];

    public static function kur(array $kartlar): void {
        self::$harita = [];
        foreach ($kartlar as $k) {
            if (isset(self::OZEL[$k['id']])) $k = self::OZEL[$k['id']] + $k;
            if (isset(self::ASAMA[$k['asama']])) self::$harita[$k['id']] = $k;
        }
    }
    public static function kart($id): ?array { return self::$harita[$id] ?? null; }
    public static function hasar(array $k): int { return max(10, (int)round($k['hp'] * 0.5 / 10) * 10); }
    public static function maliyet(array $k): int { return self::MALIYET[$k['nadir']] ?? 1; }
    private static function puanDegeri(array $k): int { return in_array($k['nadir'], ['epik', 'efsane', 'ozel'], true) ? 2 : 1; }
    private static function temel($id): bool { $k = self::kart($id); return $k !== null && $k['asama'] === 'Temel'; }
    private static function rnd(int $a, int $b): int { return random_int($a, $b); }
    private static function karistir(array $d): array {
        for ($i = count($d) - 1; $i > 0; $i--) { $j = self::rnd(0, $i); [$d[$i], $d[$j]] = [$d[$j], $d[$i]]; }
        return $d;
    }
    // "12" -> 12; sayı olmayan -> null (JS Number() + isInteger karşılığı)
    public static function sayi($v): ?int {
        if (is_int($v)) return $v;
        $s = trim((string)$v);
        return preg_match('/^-?\d{1,9}$/', $s) ? (int)$s : null;
    }

    // ---------- deste ----------
    public static function desteDogrula($ids, array $koleksiyon): void {
        if (!is_array($ids) || count($ids) !== self::DESTE) throw new DuelHata('Deste ' . self::DESTE . ' kart olmalı', 409);
        $say = [];
        foreach ($ids as $id) {
            if (!is_int($id) || !self::kart($id)) throw new DuelHata('Geçersiz kart', 409);
            $say[$id] = ($say[$id] ?? 0) + 1;
        }
        foreach ($say as $id => $n) {
            if ($n > self::KOPYA) throw new DuelHata('En fazla ' . self::KOPYA . ' kopya', 409);
            if (($koleksiyon[$id] ?? 0) < $n) throw new DuelHata('Kart sende yok', 409);
        }
        if (count(array_filter($ids, fn($i) => self::temel($i))) < self::MIN_TEMEL) throw new DuelHata('En az ' . self::MIN_TEMEL . ' Temel kart', 409);
    }
    // Bot destesi: çoğu yaygın/seyrek, biraz nadir
    public static function botDeste(): array {
        $agirlik = ['yaygin' => 6, 'seyrek' => 4, 'nadir' => 2, 'epik' => 1];
        $secenek = [];
        foreach (self::$harita as $k) {
            if ($k['nadir'] === 'efsane' || $k['nadir'] === 'ozel') continue;
            for ($i = 0; $i < ($agirlik[$k['nadir']] ?? 1); $i++) $secenek[] = $k['id'];
        }
        $deste = [];
        $say = [];
        $temelSay = 0;
        $guard = 0;
        while (count($deste) < self::DESTE && $guard++ < 5000) {
            $id = $secenek[self::rnd(0, count($secenek) - 1)];
            if (($say[$id] ?? 0) >= 2) continue;
            if (count($deste) >= self::DESTE - self::MIN_TEMEL && !self::temel($id) && $temelSay < self::MIN_TEMEL) continue;
            $say[$id] = ($say[$id] ?? 0) + 1;
            $deste[] = $id;
            if (self::temel($id)) $temelSay++;
        }
        return $deste;
    }

    // ---------- maç kurulumu ----------
    private static function oyuncu(string $ad, string $key, array $deste, bool $bot): array {
        $t = 0;
        do {
            $d = self::karistir($deste);
            $el = array_slice($d, 0, self::EL);
        } while (!array_filter($el, fn($i) => self::temel($i)) && ++$t < 200);
        return ['ad' => $ad, 'k' => $key, 'bot' => $bot, 'deste' => array_slice($d, self::EL), 'el' => $el, 'aktif' => null, 'bank' => [], 'atik' => [],
            'puan' => 0, 'eh' => false, 'gh' => false, 'pt' => 0, 'hazir' => false];
    }
    // $a, $b: ['ad' =>, 'k' =>, 'deste' =>, 'bot' => (isteğe bağlı)]
    public static function yeniMac(string $id, array $a, array $b): array {
        $st = ['id' => $id, 'faz' => 'hazirlik', 'sira' => 0, 'tur' => 0,
            'o' => [self::oyuncu($a['ad'], $a['k'], $a['deste'], !empty($a['bot'])), self::oyuncu($b['ad'], $b['k'], $b['deste'], !empty($b['bot']))],
            'ev' => [], 'seq' => 0, 'kazanan' => null, 'sebep' => null, 't' => time()];
        foreach ([0, 1] as $p) if ($st['o'][$p]['bot']) self::botHazirlik($st, $p);
        self::basla($st);
        return $st;
    }
    private static function olay(array &$st, array $e): void {
        $st['ev'][] = ['n' => ++$st['seq']] + $e;
        if (count($st['ev']) > 30) array_shift($st['ev']);
    }
    private static function poke($id, int $pt): array { $k = self::kart($id); return ['id' => $id, 'hp' => $k['hp'], 'max' => $k['hp'], 'e' => 0, 'g' => $pt]; }

    private static function hazirlikYap(array &$st, int $p, array $P): void {
        $me = &$st['o'][$p];
        if ($me['hazir']) throw new DuelHata('Zaten hazırsın', 409);
        $a = self::sayi($P['ak'] ?? null);
        $b = [];
        foreach (explode(',', (string)($P['b'] ?? '')) as $t) if ($t !== '') $b[] = self::sayi($t);
        $hepsi = array_merge([$a], $b);
        foreach ($hepsi as $i) if (!is_int($i) || $i < 0 || $i >= count($me['el'])) throw new DuelHata('Geçersiz seçim');
        if (count(array_unique($hepsi)) !== count($hepsi) || count($b) > self::BANK) throw new DuelHata('Geçersiz seçim');
        foreach ($hepsi as $i) if (!self::temel($me['el'][$i])) throw new DuelHata('Yalnız Temel kart', 409);
        $me['aktif'] = self::poke($me['el'][$a], 0);
        $me['bank'] = array_map(fn($i) => self::poke($me['el'][$i], 0), $b);
        $kalan = [];
        foreach ($me['el'] as $i => $id) if (!in_array($i, $hepsi, true)) $kalan[] = $id;
        $me['el'] = $kalan;
        $me['hazir'] = true;
        self::olay($st, ['k' => 'hazir', 'p' => $p]);
    }
    private static function botHazirlik(array &$st, int $p): void {
        $me = $st['o'][$p];
        $idx = array_keys(array_filter($me['el'], fn($i) => self::temel($i)));
        usort($idx, fn($x, $y) => self::kart($me['el'][$y])['hp'] <=> self::kart($me['el'][$x])['hp']);
        self::hazirlikYap($st, $p, ['ak' => $idx[0], 'b' => implode(',', array_slice($idx, 1, 2))]);
    }
    private static function basla(array &$st): void {
        if ($st['faz'] !== 'hazirlik' || !$st['o'][0]['hazir'] || !$st['o'][1]['hazir']) return;
        $st['faz'] = 'oyun';
        $st['sira'] = self::rnd(0, 1);
        self::turBasla($st);
        self::botlariOynat($st);
    }

    // ---------- tur akışı ----------
    private static function bitir(array &$st, int $kazanan, string $sebep): void {
        $st['faz'] = 'bitti'; $st['kazanan'] = $kazanan; $st['sebep'] = $sebep;
        self::olay($st, ['k' => 'bitti', 'p' => $kazanan, 's' => $sebep]);
    }
    private static function turBasla(array &$st): void {
        $me = &$st['o'][$st['sira']];
        $me['pt']++; $st['tur']++; $me['eh'] = true; $me['gh'] = true;
        if (count($me['el']) < self::EL_MAX) {
            if (!$me['deste']) { self::bitir($st, 1 - $st['sira'], 'deste'); return; }
            $me['el'][] = array_shift($me['deste']);
            self::olay($st, ['k' => 'cek', 'p' => $st['sira']]);
        }
    }
    public static function turBitir(array &$st): void {
        $st['sira'] = 1 - $st['sira'];
        self::turBasla($st);
    }

    // 'a' = aktif, sayı = sıra; yoksa null. Gerçek kayda referans döner.
    private static function &hedef(array &$me, $h) {
        static $yok = null;
        $yok = null;
        if ($h === 'a') { if ($me['aktif']) return $me['aktif']; return $yok; }
        $i = self::sayi($h);
        if ($i !== null && isset($me['bank'][$i])) return $me['bank'][$i];
        return $yok;
    }
    private static function hedefAd($h) { return $h === 'a' ? 'a' : self::sayi($h); }

    public static function eylem(array &$st, int $p, string $a, array $P): void {
        if ($st['faz'] === 'bitti') throw new DuelHata('Maç bitti', 409);
        $me = &$st['o'][$p];
        $rakip = &$st['o'][1 - $p];
        if ($st['faz'] === 'hazirlik') {
            if ($a !== 'hazir' && $a !== 'teslim') throw new DuelHata('Önce hazırlan', 409);
            if ($a === 'hazir') { self::hazirlikYap($st, $p, $P); self::basla($st); return; }
        }
        if ($a === 'teslim') { self::bitir($st, 1 - $p, 'teslim'); return; }
        if ($st['sira'] !== $p) throw new DuelHata('Sıra sende değil', 409);

        if (!$me['aktif']) {                       // KO sonrası terfi
            if ($a !== 'terfi') throw new DuelHata('Yeni Pokémon seç', 409);
            $b = self::sayi($P['b'] ?? null);
            if ($b === null || !isset($me['bank'][$b])) throw new DuelHata('Geçersiz');
            $me['aktif'] = array_splice($me['bank'], $b, 1)[0];
            self::olay($st, ['k' => 'terfi', 'p' => $p, 'id' => $me['aktif']['id']]);
            return;
        }

        if ($a === 'oyna') {
            $i = self::sayi($P['i'] ?? null);
            if ($i === null || !isset($me['el'][$i])) throw new DuelHata('Geçersiz');
            $id = $me['el'][$i];
            if (!self::temel($id)) throw new DuelHata('Yalnız Temel kart', 409);
            if (count($me['bank']) >= self::BANK) throw new DuelHata('Sıra dolu', 409);
            array_splice($me['el'], $i, 1);
            $me['bank'][] = self::poke($id, $me['pt']);
            self::olay($st, ['k' => 'oyna', 'p' => $p, 'id' => $id]);
            return;
        }
        if ($a === 'evril') {
            $i = self::sayi($P['i'] ?? null);
            $h = &self::hedef($me, $P['h'] ?? null);
            if ($i === null || !isset($me['el'][$i]) || !$h) throw new DuelHata('Geçersiz');
            $id = $me['el'][$i];
            $yeni = self::kart($id);
            $eski = self::kart($h['id']);
            if (self::ASAMA[$yeni['asama']] !== self::ASAMA[$eski['asama']] + 1 || $yeni['tip'] !== $eski['tip']) throw new DuelHata('Evrim uymuyor', 409);
            if ($h['g'] >= $me['pt']) throw new DuelHata('Bu tur evrilemez', 409);
            $alinan = $h['max'] - $h['hp'];
            array_splice($me['el'], $i, 1);
            $me['atik'][] = $h['id'];
            $h['id'] = $id; $h['max'] = $yeni['hp']; $h['hp'] = max(1, $yeni['hp'] - $alinan); $h['g'] = $me['pt'];
            self::olay($st, ['k' => 'evril', 'p' => $p, 'id' => $id, 'h' => self::hedefAd($P['h'] ?? null)]);
            return;
        }
        if ($a === 'enerji') {
            $h = &self::hedef($me, $P['h'] ?? null);
            if (!$h) throw new DuelHata('Geçersiz');
            if (!$me['eh']) throw new DuelHata('Enerji kullanıldı', 409);
            $me['eh'] = false; $h['e']++;
            self::olay($st, ['k' => 'enerji', 'p' => $p, 'h' => self::hedefAd($P['h'] ?? null)]);
            return;
        }
        if ($a === 'geri') {
            $b = self::sayi($P['b'] ?? null);
            if ($b === null || !isset($me['bank'][$b])) throw new DuelHata('Geçersiz');
            if (!$me['gh']) throw new DuelHata('Bu tur çekildin', 409);
            if ($me['aktif']['e'] < 1) throw new DuelHata('Enerji gerek', 409);
            $me['aktif']['e']--; $me['gh'] = false;
            $yeni = array_splice($me['bank'], $b, 1)[0];
            $me['bank'][] = $me['aktif'];
            $me['aktif'] = $yeni;
            self::olay($st, ['k' => 'geri', 'p' => $p, 'id' => $yeni['id']]);
            return;
        }
        if ($a === 'saldir') {
            if ($me['pt'] <= 1 && $st['tur'] <= 2) throw new DuelHata('İlk tur saldırı yok', 409);
            if (!$rakip['aktif']) throw new DuelHata('Hedef yok', 409);
            $k = self::kart($me['aktif']['id']);
            if ($me['aktif']['e'] < self::maliyet($k)) throw new DuelHata('Enerji yetmiyor', 409);
            $rk = self::kart($rakip['aktif']['id']);
            $zayif = (self::ZAYIF[$rk['tip']] ?? null) === $k['tip'];
            $d = self::hasar($k) * ($zayif ? 2 : 1);
            $rakip['aktif']['hp'] -= $d;
            $ko = $rakip['aktif']['hp'] <= 0;
            self::olay($st, ['k' => 'saldir', 'p' => $p, 'id' => $me['aktif']['id'], 'hedef' => $rakip['aktif']['id'], 'd' => $d, 'z' => $zayif, 'ko' => $ko]);
            if ($ko) {
                $rakip['atik'][] = $rakip['aktif']['id'];
                $rakip['aktif'] = null;
                $me['puan'] += self::puanDegeri($rk);
                if ($me['puan'] >= self::KAZAN) { self::bitir($st, $p, 'puan'); return; }
                if (!$rakip['bank']) { self::bitir($st, $p, 'bos'); return; }
            }
            self::turBitir($st);
            return;
        }
        if ($a === 'pas') { self::turBitir($st); return; }
        throw new DuelHata('Bilinmeyen işlem', 400);
    }

    // ---------- bot ----------
    private static function botTur(array &$st, int $p): void {
        $dene = function (string $a, array $P) use (&$st, $p): bool {
            try { self::eylem($st, $p, $a, $P); return true; } catch (DuelHata $e) { return false; }
        };
        $me = &$st['o'][$p];
        if (!$me['aktif']) {
            $idx = array_keys($me['bank']);
            usort($idx, fn($x, $y) => $me['bank'][$y]['hp'] <=> $me['bank'][$x]['hp']);
            $dene('terfi', ['b' => $idx[0] ?? null]);
            return;
        }
        // bank doldur
        for ($g = 0; $g < 4 && count($me['bank']) < self::BANK; $g++) {
            $idx = array_keys(array_filter($me['el'], fn($i) => self::temel($i)));
            usort($idx, fn($x, $y) => self::kart($me['el'][$y])['hp'] <=> self::kart($me['el'][$x])['hp']);
            if (!$idx || !$dene('oyna', ['i' => $idx[0]])) break;
        }
        // evrim
        for ($g = 0; $g < 4; $g++) {
            $yapildi = false;
            for ($i = 0; $i < count($me['el']) && !$yapildi; $i++) {
                $hedefler = ['a'];
                foreach (array_keys($me['bank']) as $j) $hedefler[] = (string)$j;
                foreach ($hedefler as $h) if ($dene('evril', ['i' => $i, 'h' => $h])) { $yapildi = true; break; }
            }
            if (!$yapildi) break;
        }
        // enerji: saldırabilecek en yakın Pokémon'a
        if ($me['eh']) {
            $a = $me['aktif'];
            $dene('enerji', ['h' => ($a['e'] < self::maliyet(self::kart($a['id'])) || !$me['bank']) ? 'a' : '0']);
        }
        // saldır, olmazsa geç
        if (!$dene('saldir', [])) $dene('pas', []);
    }
    public static function botlariOynat(array &$st): void {
        $guard = 0;
        while ($st['faz'] === 'oyun' && $st['o'][$st['sira']]['bot'] && $guard++ < 40) {
            $s0 = $st['sira'];
            $n0 = $st['seq'];
            self::botTur($st, $s0);
            if ($st['sira'] === $s0 && $st['faz'] === 'oyun' && $st['seq'] === $n0) self::turBitir($st);   // takıldıysa turu geç
        }
    }

    // ---------- görünüm (gizli bilgiyi süzer) ----------
    public static function gorunum(array $st, int $p): array {
        $me = $st['o'][$p];
        $r = $st['o'][1 - $p];
        $pk = fn($x) => $x === null ? null : ['id' => $x['id'], 'hp' => $x['hp'], 'max' => $x['max'], 'e' => $x['e'], 'g' => $x['g']];
        return [
            'id' => $st['id'], 'faz' => $st['faz'], 'sira' => $st['sira'], 'ben' => $p, 'tur' => $st['tur'], 'kazanan' => $st['kazanan'],
            'sebep' => $st['sebep'], 'seq' => $st['seq'], 't' => $st['t'],
            'me' => ['ad' => $me['ad'], 'el' => $me['el'], 'desteN' => count($me['deste']), 'aktif' => $pk($me['aktif']), 'bank' => array_map($pk, $me['bank']),
                'puan' => $me['puan'], 'eh' => $me['eh'], 'gh' => $me['gh'], 'pt' => $me['pt'], 'hazir' => $me['hazir'], 'atikN' => count($me['atik'])],
            'rakip' => ['ad' => $r['ad'], 'bot' => $r['bot'], 'elN' => count($r['el']), 'desteN' => count($r['deste']), 'aktif' => $pk($r['aktif']),
                'bank' => array_map($pk, $r['bank']), 'puan' => $r['puan'], 'hazir' => $r['hazir'], 'atikN' => count($r['atik'])],
            'ev' => $st['ev'],
        ];
    }
}
