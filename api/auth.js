const { getSql, ensureTables } = require('../lib/db');
const {
  hashPassword,
  verifyPassword,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
} = require('../lib/auth');

module.exports = async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      const user = getSessionUser(req);
      return res.status(200).json({ user });
    }

    if (req.method !== 'POST') {
      return res.status(405).json({ error: '不支援的請求方式' });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
    const { action } = body;

    if (action === 'logout') {
      clearSessionCookie(res);
      return res.status(200).json({ ok: true });
    }

    const sql = getSql();
    await ensureTables(sql);

    if (action === 'register') {
      const email = String(body.email || '').trim().toLowerCase();
      const name = String(body.name || '').trim();
      const password = String(body.password || '');

      if (!email || !name || password.length < 6) {
        return res.status(400).json({ error: '請填寫 Email、稱呼，且密碼至少需要 6 個字元' });
      }

      const existing = await sql`SELECT id FROM users WHERE email = ${email}`;
      if (existing.length > 0) {
        return res.status(409).json({ error: '這個 Email 已經註冊過了，請直接登入' });
      }

      const passwordHash = hashPassword(password);
      const rows = await sql`
        INSERT INTO users (email, name, password_hash)
        VALUES (${email}, ${name}, ${passwordHash})
        RETURNING id, email, name
      `;
      const user = rows[0];
      setSessionCookie(res, user);
      return res.status(201).json({ user: { userId: user.id, email: user.email, name: user.name } });
    }

    if (action === 'login') {
      const email = String(body.email || '').trim().toLowerCase();
      const password = String(body.password || '');

      if (!email || !password) {
        return res.status(400).json({ error: '請輸入 Email 與密碼' });
      }

      const rows = await sql`
        SELECT id, email, name, password_hash
        FROM users
        WHERE email = ${email}
      `;
      if (rows.length === 0 || !verifyPassword(password, rows[0].password_hash)) {
        return res.status(401).json({ error: 'Email 或密碼不正確' });
      }

      const user = rows[0];
      setSessionCookie(res, user);
      return res.status(200).json({ user: { userId: user.id, email: user.email, name: user.name } });
    }

    return res.status(400).json({ error: '未知的操作類型' });
  } catch (err) {
    console.error('Auth API error:', err);
    return res.status(500).json({ error: err.message || '伺服器發生錯誤' });
  }
};
