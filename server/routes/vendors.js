// server/routes/vendors.js - 维护商管理
const router = require('express').Router()
const pool = require('../db')
const { addLog } = require('./logs')

// 获取维护商列表
router.get('/list', async (req, res) => {
  try {
    const { keyword, status, page = 1, pageSize = 20 } = req.query
    let sql = 'SELECT * FROM vendors WHERE 1=1'
    const params = []

    if (keyword) {
      sql += ' AND (name LIKE ? OR user_id LIKE ? OR phone LIKE ?)'
      const k = `%${keyword}%`
      params.push(k, k, k)
    }
    if (status !== undefined && status !== '') {
      sql += ' AND status = ?'
      params.push(status)
    }

    const countSql = sql.replace('SELECT *', 'SELECT COUNT(*) as total')
    const [[{ total }]] = await pool.query(countSql, params)

    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'
    params.push(Number(pageSize), (Number(page) - 1) * Number(pageSize))

    const [rows] = await pool.query(sql, params)
    res.json({ code: 200, msg: 'ok', data: { list: rows, total, page: Number(page), pageSize: Number(pageSize) } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 获取维护商详情
router.get('/detail/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM vendors WHERE id = ?', [req.params.id])
    if (!rows.length) return res.json({ code: 404, msg: '维护商不存在' })
    res.json({ code: 200, msg: 'ok', data: rows[0] })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 创建维护商
router.post('/create', async (req, res) => {
  try {
    const { name, user_id, phone, remark, status } = req.body
    if (!name) return res.json({ code: 400, msg: '维护商名称不能为空' })
    if (!user_id) return res.json({ code: 400, msg: '用户ID不能为空' })

    // 检查 user_id 唯一性
    const [exists] = await pool.query('SELECT id FROM vendors WHERE user_id = ?', [user_id])
    if (exists.length) return res.json({ code: 400, msg: '用户ID已存在' })

    const [result] = await pool.query(
      'INSERT INTO vendors (name, user_id, phone, remark, status) VALUES (?, ?, ?, ?, ?)',
      [name, user_id, phone || '', remark || '', status !== undefined ? status : 1]
    )
    await addLog('管理员', 'create', 'vendor', result.insertId, '新增维护商：' + name)
    res.json({ code: 200, msg: '创建成功', data: { id: result.insertId } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 更新维护商
router.put('/update/:id', async (req, res) => {
  try {
    const { name, user_id, phone, remark, status } = req.body
    if (!name) return res.json({ code: 400, msg: '维护商名称不能为空' })
    if (!user_id) return res.json({ code: 400, msg: '用户ID不能为空' })

    // 检查 user_id 是否被其他记录占用
    const [conflict] = await pool.query(
      'SELECT id FROM vendors WHERE user_id = ? AND id != ?',
      [user_id, req.params.id]
    )
    if (conflict.length) return res.json({ code: 400, msg: '用户ID已被其他维护商使用' })

    await pool.query(
      'UPDATE vendors SET name=?, user_id=?, phone=?, remark=?, status=? WHERE id=?',
      [name, user_id, phone || '', remark || '', status !== undefined ? status : 1, req.params.id]
    )
    await addLog('管理员', 'update', 'vendor', req.params.id, '更新维护商：' + name)
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 删除维护商
router.delete('/delete/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM vendors WHERE id = ?', [req.params.id])
    await addLog('管理员', 'delete', 'vendor', req.params.id, '删除维护商')
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 批量删除维护商
router.post('/batch-delete', async (req, res) => {
  try {
    const { ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) return res.json({ code: 400, msg: 'ids不能为空' })
    const placeholders = ids.map(() => '?').join(',')
    await pool.query(`DELETE FROM vendors WHERE id IN (${placeholders})`, ids)
    await addLog('管理员', 'delete', 'vendor', 0, `批量删除维护商 (${ids.length}条)`)
    res.json({ code: 200, msg: `已删除 ${ids.length} 个维护商` })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
