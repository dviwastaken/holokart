<?php
// Arena: deste kaydı, bota karşı / oyuncuya karşı maç yönetimi. Kurallar inc/duel.php'de.
// Maçlar ayrı dosyalarda (data/maclar/<id>.json); oyuncu kaydında yalnızca işaretçiler var ("duello").
// eylem() oyuncular.json kilidi (islem) içinde çağrılır, bu yüzden maç dosyalarına aynı anda tek istek yazar.

final class Arena {
    const MAC_SN = 604800, ZAMAN_SN = 86400;
    const BOT_ODUL = 25, BOT_GUNLUK = 5, PVP_ODUL = 40, PVP_GUNLUK = 10;

    private static function gunNo(): int { return intdiv(time(), 86400); }

    // Oyuncunun düello kaydını tamamlar ve referans döner
    public static function &dur(array &$o): array {
        if (!isset($o['duello']) || !is_array($o['duello'])) $o['duello'] = [];
        $d = &$o['duello'];
        $d['deste'] = $d['deste'] ?? null;
        $d['mac'] = $d['mac'] ?? null;
        $d['davetler'] = $d['davetler'] ?? [];
        $d['w'] = $d['w'] ?? 0;
        $d['l'] = $d['l'] ?? 0;
        if (($d['gun']['g'] ?? null) !== self::gunNo()) $d['gun'] = ['g' => self::gunNo(), 'bot' => 0, 'pvp' => 0];
        return $d;
    }
    // Tarayıcıya giden özet (acik() içinde); maç dosyası silinmişse devam eden maç yok sayılır
    public static function ozet(array $o): array {
        $d = $o['duello'] ?? [];
        $mac = $d['mac'] ?? null;
        if ($mac && !self::macVar((string)$mac)) $mac = null;
        return ['deste' => $d['deste'] ?? null, 'mac' => $mac, 'davetler' => array_values($d['davetler'] ?? []), 'w' => $d['w'] ?? 0, 'l' => $d['l'] ?? 0];
    }

    // ---------- maç dosyaları ----------
    private static function macYolu(string $id): ?string {
        return preg_match('/^[a-f0-9]{16}$/', $id) ? VERI . 'maclar/' . $id . '.json' : null;
    }
    private static function macVar(string $id): bool {
        $f = self::macYolu($id);
        return $f !== null && is_file($f);
    }
    private static function macOku(string $id): array {
        $f = self::macYolu($id);
        if ($f === null) throw new DuelHata('Maç yok', 404);
        $fp = @fopen($f, 'r');
        if (!$fp) throw new DuelHata('Maç bulunamadı', 404);
        flock($fp, LOCK_SH);
        $st = json_decode((string)stream_get_contents($fp), true);
        flock($fp, LOCK_UN);
        fclose($fp);
        if (!is_array($st)) throw new DuelHata('Maç bulunamadı', 404);
        return $st;
    }
    private static function macYaz(array $st): void {
        $dizin = VERI . 'maclar';
        if (!is_dir($dizin)) mkdir($dizin, 0700, true);
        $json = json_encode($st, JSON_UNESCAPED_UNICODE);
        if ($json === false || file_put_contents(self::macYolu($st['id']), $json, LOCK_EX) === false) throw new DuelHata('Maç kaydedilemedi', 500);
    }
    // Yedi gündür yazılmayan maçlar silinir (yeni maç açılırken)
    private static function eskiTemizle(): void {
        foreach (glob(VERI . 'maclar/*.json') ?: [] as $f) if (@filemtime($f) < time() - self::MAC_SN) @unlink($f);
    }
    private static function yerim(array $st, string $key): int {
        foreach ($st['o'] as $i => $p) if ((string)$p['k'] === $key) return $i;
        return -1;
    }
    private static function yeniOlaylar(array $st, $son): array {
        $s = (int)$son;
        return array_values(array_filter($st['ev'], fn($e) => $e['n'] > $s));
    }
    private static function cikti(array $st, int $p, array $P): array {
        return ['mac' => Duel::gorunum($st, $p), 'ev' => self::yeniOlaylar($st, $P['son'] ?? 0)];
    }

    // Maç bitince ödül + sayaçlar + işaretçi temizliği (kilit içinde çağrılır)
    private static function sonuclandir(array &$v, array &$st): void {
        if ($st['faz'] !== 'bitti' || !empty($st['odul'])) return;
        $st['odul'] = true;
        $insan = count(array_filter($st['o'], fn($p) => !$p['bot']));
        foreach ($st['o'] as $i => $p) {
            if ($p['bot'] || !isset($v[$p['k']])) continue;
            $o = &$v[$p['k']];
            $d = &self::dur($o);
            if ($d['mac'] === $st['id']) $d['mac'] = null;
            $kazandi = $st['kazanan'] === $i;
            if ($kazandi) $d['w']++; else $d['l']++;
            if ($kazandi) {
                if ($insan === 1 && $d['gun']['bot'] < self::BOT_GUNLUK) { $d['gun']['bot']++; $o['jeton'] += self::BOT_ODUL; }
                elseif ($insan === 2 && $d['gun']['pvp'] < self::PVP_GUNLUK) { $d['gun']['pvp']++; $o['jeton'] += self::PVP_ODUL; }
            }
            unset($o, $d);
        }
    }

    // Devam eden maç var mı? Dosyası silinmiş (7 gün) ya da bitmiş maç sayılmaz, işaretçi temizlenir.
    private static function mesgul(array &$d): bool {
        if ($d['mac']) {
            try { if (self::macOku((string)$d['mac'])['faz'] !== 'bitti') return true; }
            catch (DuelHata $e) { if ($e->kod !== 404) throw $e; }
        }
        $d['mac'] = null;
        return false;
    }

    // $v: tüm oyuncular, $o: istek sahibi (ikisi de islem() kilidi içinde), $key: oyuncu anahtarı
    // DuelHata fırlatabilir; çağıran hata() cevabına çevirir (değişiklik yazılmaz).
    public static function eylem(array &$v, array &$o, string $key, string $a, array $P): array {
        Duel::kur(kartlar());
        $d = &self::dur($o);

        if ($a === 'arena_deste') {
            $ids = [];
            foreach (explode(',', (string)($P['kartlar'] ?? '')) as $t) if ($t !== '') $ids[] = Duel::sayi($t);
            Duel::desteDogrula($ids, $o['koleksiyon'] ?? []);
            $d['deste'] = $ids;
            return [];
        }

        if ($a === 'arena_temizle') {
            self::mesgul($d);       // kaydı silinmiş ya da bitmiş maçın işaretçisini kaldırır
            return [];
        }

        if ($a === 'arena_bot' || $a === 'arena_kabul') {
            if (self::mesgul($d)) throw new DuelHata('Devam eden maç var', 409);
            if (!$d['deste']) throw new DuelHata('Önce deste kur', 409);
            Duel::desteDogrula($d['deste'], $o['koleksiyon'] ?? []);
            $id = bin2hex(random_bytes(8));
            self::eskiTemizle();
            if ($a === 'arena_bot') {
                $st = Duel::yeniMac($id, ['ad' => $o['ad'], 'k' => $key, 'deste' => $d['deste']], ['ad' => 'Bot', 'k' => 'bot:' . $id, 'deste' => Duel::botDeste(), 'bot' => true]);
            } else {
                $n = null;
                foreach ($d['davetler'] as $i => $x) if ((string)$x['k'] === (string)($P['k'] ?? '')) $n = $i;
                if ($n === null) throw new DuelHata('Davet yok', 404);
                $dk = (string)$d['davetler'][$n]['k'];
                if (!isset($v[$dk])) { array_splice($d['davetler'], $n, 1); throw new DuelHata('Oyuncu yok', 404); }
                $r = &$v[$dk];
                $rd = &self::dur($r);
                if (self::mesgul($rd)) throw new DuelHata('Rakip meşgul', 409);
                if (!$rd['deste']) throw new DuelHata('Rakibin destesi yok', 409);
                try { Duel::desteDogrula($rd['deste'], $r['koleksiyon'] ?? []); }
                catch (DuelHata $e) { throw new DuelHata('Rakibin destesi geçersiz', 409); }
                $st = Duel::yeniMac($id, ['ad' => $r['ad'], 'k' => $dk, 'deste' => $rd['deste']], ['ad' => $o['ad'], 'k' => $key, 'deste' => $d['deste']]);
                $rd['mac'] = $id;
                array_splice($d['davetler'], $n, 1);
                unset($r, $rd);
            }
            $d['mac'] = $id;
            self::macYaz($st);
            return self::cikti($st, self::yerim($st, $key), $P);
        }

        if ($a === 'arena_davet') {
            if (!$d['deste']) throw new DuelHata('Önce deste kur', 409);
            $k = anahtar(trim((string)($P['ad'] ?? '')));
            if ($k === '' || $k === $key || !isset($v[$k])) throw new DuelHata('Oyuncu bulunamadı', 404);
            $r = &$v[$k];
            $rd = &self::dur($r);
            foreach ($rd['davetler'] as $x) if ((string)$x['k'] === $key) throw new DuelHata('Zaten davet ettin', 409);
            if (count($rd['davetler']) >= 5) throw new DuelHata('Rakibin kutusu dolu', 409);
            $rd['davetler'][] = ['k' => $key, 'ad' => $o['ad'], 't' => time()];
            unset($r, $rd);
            return [];
        }

        if ($a === 'arena_red') {
            $d['davetler'] = array_values(array_filter($d['davetler'], fn($x) => (string)$x['k'] !== (string)($P['k'] ?? '')));
            return [];
        }

        if ($a === 'arena_hamle' || $a === 'arena_zaman') {
            $st = self::macOku((string)($P['id'] ?? ''));
            $p = self::yerim($st, $key);
            if ($p < 0) throw new DuelHata('Bu maç senin değil', 403);
            if ($a === 'arena_zaman') {
                if ($st['faz'] === 'bitti') throw new DuelHata('Maç bitti', 409);
                $bekleyen = $st['faz'] === 'hazirlik' ? (!$st['o'][1 - $p]['hazir'] && $st['o'][$p]['hazir']) : $st['sira'] !== $p;
                if (!$bekleyen || time() - $st['t'] < self::ZAMAN_SN) throw new DuelHata('Henüz erken', 409);
                Duel::eylem($st, 1 - $p, 'teslim', []);     // rakip zaman aşımıyla yenilir
                $st['sebep'] = 'zaman';
                $st['kazanan'] = $p;
            } else {
                Duel::eylem($st, $p, (string)($P['x'] ?? ''), $P);
                Duel::botlariOynat($st);
            }
            $st['t'] = time();
            self::sonuclandir($v, $st);
            self::macYaz($st);
            return self::cikti($st, $p, $P);
        }

        throw new DuelHata('Bilinmeyen işlem', 400);
    }

    // Kilitsiz okuma: maç ekranı yoklaması
    public static function izle(string $key, array $P): array {
        Duel::kur(kartlar());
        $st = self::macOku((string)($P['id'] ?? ''));
        $p = self::yerim($st, $key);
        if ($p < 0) throw new DuelHata('Bu maç senin değil', 403);
        return self::cikti($st, $p, $P);
    }
}
