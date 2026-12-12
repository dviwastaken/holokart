# Holokart — Pokémon Kart Açma

Paket aç, koleksiyon topla, pazarda kart sat ya da takas et.
MBP 281 İnternet Programcılığı II proje ödevi: PHP + JSON + oturumlu giriş.

## Özellikler
- Kayıt / giriş / çıkış (PHP session, `password_hash` / `password_verify`)
- Paket açma, koleksiyon, favori, vitrin kartı, profil fotoğrafı
- **CRUD: pazar ilanı** — ekle (`ilanver`), listele (`pazar`), güncelle (`ilanguncelle`), sil (`iptal`)
- Sunucu tarafı doğrulama; hata mesajı alanı söyler (ör. `Fiyat: 1-99999 arası tam sayı`)
- Boş durumlar: "Henüz kayıt eklenmedi", "Uygun kayıt bulunamadı"
- **Arena:** koleksiyondan 30 kartlık deste kur, bota ya da başka oyuncuya karşı düello (davet gönder/kabul et, hazırlık, evrim, enerji, zayıflık ×2, 3 puan kazanır). Kurallar sunucuda; kazanana günlük sınırla jeton ödülü
- Açık / koyu tema (localStorage)

## XAMPP ile çalıştırma
1. Klasörü `C:\xampp\htdocs\pokemon-kart-acma` olarak kopyala.
2. XAMPP Control Panel → **Apache** → Start (port **80**).
3. Tarayıcı: <http://localhost/pokemon-kart-acma/>

Gerekenler: PHP 8.0+ (XAMPP 8.2 ile denendi), Apache `AllowOverride All` (XAMPP'te varsayılan).

Apache başlarken `libssh2_crypto_engine ... php_curl.dll` hatası çıkarsa `C:\xampp\php\php.ini` içinde `extension=curl` satırının başına `;` koy (proje curl kullanmaz). Denenen ayar dosyası: [`docs/php.ini-xampp`](docs/php.ini-xampp).
Alternatif: klasörde `php -S localhost:8000` → <http://localhost:8000/>

## Demo hesabı
| Kullanıcı | Şifre |
|---|---|
| `demo` | `demo1234` |

Diğer örnek oyuncular: `ayse`, `mert`, `zeynep` (pazarda ilanları var). Hepsi sentetik.
Demo verisini sıfırlamak için: `php inc/tohum.php`

## Veri dosyaları (JSON)
| Dosya | İçerik |
|---|---|
| `data/oyuncular.json` | Oyuncular, şifre hash'leri, koleksiyonlar, ilanlar |
| `data/kartlar.json` | Kart kataloğu |
| `data/paketler.json` | Paket türleri ve fiyatları |
| `data/maclar/` | Arena maçları, maç başına bir JSON (otomatik oluşur, 7 gün yazılmayan silinir) |
| `data/oturum/` | PHP oturum dosyaları (otomatik oluşur, repoda yok) |

- `data/` ve `inc/` klasörleri `.htaccess` (`Require all denied`) ile web'den kapalı.
- Yazma işlemleri `flock` ile kilitli; JSON bozuksa dosya ezilmez, "Veri dosyası okunamadı" döner.

## localStorage
| Anahtar | Değer |
|---|---|
| `pk_tema` | `koyu` / `acik` — sayfa açılırken uygulanır |
| `pk_filtre_<kullanıcı>` | Koleksiyon filtresi (nadirlik, seri, tip, favori) |

localStorage'a şifre, hash, oturum ya da yetki bilgisi yazılmaz.

## Dosya yapısı
```
index.php     Sayfa; oturum kontrolü sunucuda
api.php       Tüm eylemler (JSON yanıt)
inc/ortak.php Oturum, JSON okuma/yazma, doğrulama yardımcıları
inc/duel.php  Arena kuralları (deste, tur, saldırı, bot)
inc/arena.php Arena maç yönetimi (deste, davet, ödül)
app.js        Oyun arayüzü
giris.js      Giriş / kayıt formu
tema.js       Tema tercihi (localStorage)
hareket.js    Kart animasyonları
arena.js      Arena arayüzü
arena.css     Arena stilleri
style.css     Stiller
```

## Bilinen eksikler
- Kart görselleri GitHub'dan yüklenir; internet yoksa görseller görünmez.
- `php -S` `.htaccess` kurallarını uygulamaz; veri klasörü koruması için Apache (XAMPP) gerekir.
- Eşzamanlı çok kullanıcıda tek JSON dosyası darboğaz olur (ödev kapsamı için yeterli).
