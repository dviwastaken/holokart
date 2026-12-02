// Giriş / kayıt formu. Asıl doğrulama sunucuda (api.php); burada yalnızca gönderim ve hata gösterimi var.
(() => {
  const $ = s => document.querySelector(s);
  let mod = 'giris';

  document.querySelectorAll('#giris .sek button').forEach(b => b.addEventListener('click', () => {
    mod = b.dataset.m;
    document.querySelectorAll('#giris .sek button').forEach(x => x.classList.toggle('aktif', x === b));
    $('#gonder').textContent = mod === 'giris' ? 'Giriş' : 'Kayıt';
    $('#sifre').autocomplete = mod === 'giris' ? 'current-password' : 'new-password';
    temizle();
  }));

  function temizle() {
    $('#hata').textContent = '';
    document.querySelectorAll('#giris .hatali').forEach(e => e.classList.remove('hatali'));
  }

  $('#form').addEventListener('submit', async e => {
    e.preventDefault();
    temizle();
    $('#gonder').disabled = true;
    const govde = new URLSearchParams({ a: mod, kullanici: $('#kad').value.trim(), sifre: $('#sifre').value });
    let r;
    try {
      const yanit = await fetch('api.php', { method: 'POST', body: govde, credentials: 'same-origin' });
      r = await yanit.json();
    } catch { r = { hata: 'Sunucuya ulaşılamadı' }; }
    $('#gonder').disabled = false;
    if (r.hata) {
      $('#hata').textContent = r.hata;
      if (r.alan) $('#' + r.alan)?.classList.add('hatali');
      return;
    }
    location.reload();
  });
})();
