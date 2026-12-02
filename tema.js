// Tema tercihi localStorage'da ('pk_tema': 'koyu' | 'acik'). Sayfa çizilmeden önce uygulanır.
// Burada yalnızca görünüm tercihi tutulur; şifre, oturum ya da yetki bilgisi asla yazılmaz.
(() => {
  const ANAHTAR = 'pk_tema';
  const kok = document.documentElement;
  kok.dataset.tema = localStorage.getItem(ANAHTAR) === 'acik' ? 'acik' : 'koyu';

  document.addEventListener('DOMContentLoaded', () => {
    const btn = document.getElementById('temaBtn');
    if (!btn) return;
    const ikon = () => { btn.textContent = kok.dataset.tema === 'acik' ? '🌙' : '☀'; };
    ikon();
    btn.addEventListener('click', () => {
      kok.dataset.tema = kok.dataset.tema === 'acik' ? 'koyu' : 'acik';
      localStorage.setItem(ANAHTAR, kok.dataset.tema);
      ikon();
    });
  });
})();
