// Receives requests from the contact form and forwards them to Telegram.
// Needs two environment variables in Vercel: TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID.
const SERVICES = ['Розробка дизайну', 'Розробка сайту', 'Створення Telegram-бота'];

module.exports = async (req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.status(204).end();
  // One-time setup helper: GET /api/lead?setup=1 makes the bot send each person who
  // pressed Start their own chat ID, in Telegram. Nothing is shown on the web.
  if (req.method === 'GET' && req.query && req.query.setup === '1') {
    const tk = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
    if (!tk) return res.status(500).json({ ok: false, error: 'not_configured' });
    try {
      const u = await (await fetch(`https://api.telegram.org/bot${tk}/getUpdates`)).json();
      if (!u.ok) return res.status(502).json({ ok: false, error: 'telegram', detail: String(u.description || '').slice(0, 120) });
      const ids = [...new Set((u.result || []).map(x => (x.message || x.my_chat_member || {}).chat).filter(c => c && c.type === 'private').map(c => c.id))].slice(-3);
      for (const id of ids) {
        await fetch(`https://api.telegram.org/bot${tk}/sendMessage`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: id, text: `✅ Бот на зв’язку!\n\nВаш Chat ID:\n${id}\n\nСкопіюйте це число у змінну TELEGRAM_CHAT_ID у Vercel.` }) });
      }
      return res.status(200).json({ ok: true, sent: ids.length });
    } catch (_) { return res.status(502).json({ ok: false, error: 'telegram' }); }
  }
  if (req.method !== 'POST') return res.status(405).json({ ok: false });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (_) { b = {}; } }
  b = b || {};
  if (b.website) return res.status(200).json({ ok: true }); // honeypot: bots fill it, people don't see it

  const clean = (v, n) => String(v == null ? '' : v).replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);
  const name = clean(b.name, 80);
  const phone = clean(b.phone, 24);
  const i = Number(b.interest);
  const lang = b.lang === 'en' ? 'EN' : 'UA';
  if (name.length < 2 || phone.replace(/\D/g, '').length < 9 || !SERVICES[i]) {
    return res.status(400).json({ ok: false, error: 'invalid' });
  }

  const token = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
  const chat = String(process.env.TELEGRAM_CHAT_ID || '').trim();
  if (!token || !chat) return res.status(500).json({ ok: false, error: 'not_configured' });

  const time = new Date().toLocaleString('uk-UA', { timeZone: 'Europe/Kyiv', dateStyle: 'short', timeStyle: 'short' });
  const text = `🆕 Нова заявка з сайту\n\n👤 Ім’я: ${name}\n📞 Телефон: ${phone}\n💡 Цікавить: ${SERVICES[i]}\n\n🌐 Версія сайту: ${lang} · ${time}`;

  try {
    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) return res.status(502).json({ ok: false, error: 'telegram', detail: String(j.description || r.status).slice(0, 120) });
    return res.status(200).json({ ok: true });
  } catch (_) {
    return res.status(502).json({ ok: false, error: 'telegram' });
  }
};
