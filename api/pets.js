const { getSql, ensureTables } = require('../lib/db');
const { getSessionUser } = require('../lib/auth');

module.exports = async function handler(req, res) {
  try {
    const user = getSessionUser(req);
    if (!user) {
      return res.status(401).json({ error: '請先登入會員' });
    }

    const sql = getSql();
    await ensureTables(sql);

    if (req.method === 'GET') {
      const pets = await sql`
        SELECT id, name, species, size, note, created_at
        FROM pets
        WHERE user_id = ${user.userId}
        ORDER BY id DESC
      `;
      return res.status(200).json({ pets });
    }

    if (req.method === 'POST') {
      const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
      const name = String(body.name || '').trim();
      const species = String(body.species || '').trim();
      const size = String(body.size || '').trim();
      const note = String(body.note || '').trim();

      if (!name || !species || !size) {
        return res.status(400).json({ error: '請填寫毛孩名字、種類與體型' });
      }

      const rows = await sql`
        INSERT INTO pets (user_id, name, species, size, note)
        VALUES (${user.userId}, ${name}, ${species}, ${size}, ${note})
        RETURNING id, name, species, size, note, created_at
      `;
      return res.status(201).json({ pet: rows[0] });
    }

    if (req.method === 'DELETE') {
      const id = Number(req.query && req.query.id);
      if (!Number.isInteger(id) || id <= 0) {
        return res.status(400).json({ error: '無效的毛孩編號' });
      }

      const deleted = await sql`
        DELETE FROM pets
        WHERE id = ${id} AND user_id = ${user.userId}
        RETURNING id
      `;
      if (deleted.length === 0) {
        return res.status(404).json({ error: '找不到這筆毛孩資料，或您沒有權限刪除' });
      }
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: '不支援的請求方式' });
  } catch (err) {
    console.error('Pets API error:', err);
    return res.status(500).json({ error: err.message || '伺服器發生錯誤' });
  }
};
