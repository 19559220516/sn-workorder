// server/routes/logs.js - 操作日志
const router = require('express').Router()
const pool = require('../db')

// 确保 logs 表存在
async function ensureLogsTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS operation_logs (
      id INT AUTO_INCREMENT PRIMARY KEY,
      operator VARCHAR(100) NOT NULL COMMENT '操作人',
      action VARCHAR(50) NOT NULL COMMENT '操作类型：create/update/delete/transfer/status_change',
      target_type VARCHAR(50) NOT NULL COMMENT '操作对象：customer/order/user',
      target_id INT DEFAULT NULL COMMENT '操作对象ID',
      detail TEXT COMMENT '操作详情',
      ip VARCHAR(50) DEFAULT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)
}
ensureLogsTable().catch(() => {})

// 记录操作日志（供其他路由调用）
async function addLog(operator, action, targetType, targetId, detail = '') {
  try {
    await pool.query(
      'INSERT INTO operation_logs (operator, action, target_type, target_id, detail) VALUES (?, ?, ?, ?, ?)',
      [operator, action, targetType, targetId, detail]
    )
  } catch (err) {
    console.error('[操作日志] 写入失败:', err.message)
  }
}

// 获取操作日志列表
router.get('/list', async (req, res) => {
  try {
    const { keyword, action, targetType, page = 1, pageSize = 20 } = req.query

    let sql = 'SELECT * FROM operation_logs WHERE 1=1'
    const params = []

    if (keyword) {
      sql += ' AND (operator LIKE ? OR detail LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw)
    }
    if (action) { sql += ' AND action = ?'; params.push(action) }
    if (targetType) { sql += ' AND target_type = ?'; params.push(targetType) }

    sql += ' ORDER BY created_at DESC'

    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit
    sql += ' LIMIT ? OFFSET ?'
    params.push(limit, offset)

    const [rows] = await pool.query(sql, params)

    // 总数
    let countSql = 'SELECT COUNT(*) AS total FROM operation_logs WHERE 1=1'
    const countParams = []
    if (keyword) {
      countSql += ' AND (operator LIKE ? OR detail LIKE ?)'
      const kw = `%${keyword}%`
      countParams.push(kw, kw)
    }
    if (action) { countSql += ' AND action = ?'; countParams.push(action) }
    if (targetType) { countSql += ' AND target_type = ?'; countParams.push(targetType) }
    const [countRows] = await pool.query(countSql, countParams)

    res.json({ code: 200, msg: 'ok', data: { list: rows, total: countRows[0].total } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 清空日志
router.delete('/clear', async (req, res) => {
  try {
    await pool.query('TRUNCATE TABLE operation_logs')
    res.json({ code: 200, msg: '日志已清空' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = { router, addLog }
