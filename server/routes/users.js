// server/routes/users.js - 用户管理
const router = require('express').Router()
const pool = require('../db')
const { addLog } = require('./logs')

// 确保 users 表有 remark 字段（兼容旧数据库）
;(async () => {
  try {
    await pool.query("ALTER TABLE users ADD COLUMN remark VARCHAR(256) DEFAULT '' COMMENT '备注' AFTER status")
    console.log('[users] 已添加 users.remark 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[users] remark字段已存在或添加失败:', e.code)
  }
})()

// 获取用户列表
router.get('/list', async (req, res) => {
  try {
    const { keyword, status, online, page = 1, pageSize = 20 } = req.query

    let sql = 'SELECT * FROM users WHERE 1=1'
    const params = []

    if (keyword) {
      sql += ' AND (name LIKE ? OR phone LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw)
    }
    if (status !== undefined && status !== '') { sql += ' AND status = ?'; params.push(parseInt(status)) }
    if (online !== undefined && online !== '') { sql += ' AND user_status = ?'; params.push(online) }

    sql += ' ORDER BY created_at DESC'
    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit
    sql += ' LIMIT ? OFFSET ?'
    params.push(limit, offset)

    const [rows] = await pool.query(sql, params)

    // 总数
    let countSql = 'SELECT COUNT(*) AS total FROM users WHERE 1=1'
    const countParams = []
    if (keyword) { countSql += ' AND (name LIKE ? OR phone LIKE ?)'; const kw = `%${keyword}%`; countParams.push(kw, kw) }
    if (status !== undefined && status !== '') { countSql += ' AND status = ?'; countParams.push(parseInt(status)) }
    if (online !== undefined && online !== '') { countSql += ' AND user_status = ?'; countParams.push(online) }
    const [countRows] = await pool.query(countSql, countParams)

    res.json({ code: 200, msg: 'ok', data: { list: rows, total: countRows[0].total } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 获取用户详情
router.get('/detail/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM users WHERE id = ?', [req.params.id])
    if (rows.length === 0) return res.json({ code: 404, msg: '用户不存在' })
    res.json({ code: 200, msg: 'ok', data: { user: rows[0] } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 新增用户
router.post('/create', async (req, res) => {
  try {
    const { openid, name, phone, status, remark } = req.body
    if (!openid || !name) return res.json({ code: 400, msg: 'openid和姓名不能为空' })

    const [exist] = await pool.query('SELECT id FROM users WHERE openid = ?', [openid])
    if (exist.length > 0) return res.json({ code: 400, msg: '该openid已存在' })

    const [result] = await pool.query(
      'INSERT INTO users (openid, name, phone, status, remark) VALUES (?, ?, ?, ?, ?)',
      [openid, name, phone || '', status !== undefined ? status : 1, remark || '']
    )
    await addLog('管理员', 'create', 'user', result.insertId, '新增用户：' + name)
    res.json({ code: 200, msg: '创建成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 更新用户
router.put('/update/:id', async (req, res) => {
  try {
    const { name, phone, status, remark } = req.body
    await pool.query(
      'UPDATE users SET name=?, phone=?, status=?, remark=? WHERE id=?',
      [name, phone || '', status !== undefined ? status : 1, remark || '', req.params.id]
    )
    await addLog('管理员', 'update', 'user', req.params.id, '更新用户：' + name)
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 删除用户
router.delete('/delete/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM users WHERE id = ?', [req.params.id])
    await addLog('管理员', 'delete', 'user', req.params.id, '删除用户')
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 批量删除用户
router.post('/batch-delete', async (req, res) => {
  try {
    const { ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) return res.json({ code: 400, msg: 'ids不能为空' })
    const placeholders = ids.map(() => '?').join(',')
    await pool.query(`DELETE FROM users WHERE id IN (${placeholders})`, ids)
    await addLog('管理员', 'delete', 'user', 0, `批量删除用户 (${ids.length}条)`)
    res.json({ code: 200, msg: `已删除 ${ids.length} 个用户` })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
