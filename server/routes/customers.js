// server/routes/customers.js - 客户管理
const router = require('express').Router()
const pool = require('../db')
const { addLog } = require('./logs')

// 自动建表
pool.query(`
  CREATE TABLE IF NOT EXISTS customers (
    id           INT PRIMARY KEY AUTO_INCREMENT,
    billing_id   VARCHAR(64)  NOT NULL DEFAULT ''   COMMENT '计费ID',
    audit_id     VARCHAR(64)  DEFAULT ''             COMMENT '审计ID',
    name         VARCHAR(64)  NOT NULL               COMMENT '客户名称',
    contact_name VARCHAR(32)  DEFAULT ''             COMMENT '联系人',
    phone        VARCHAR(20)  DEFAULT ''             COMMENT '联系电话',
    company      VARCHAR(128) DEFAULT ''             COMMENT '公司',
    address      VARCHAR(255) DEFAULT ''             COMMENT '地址',
    vendor_name  VARCHAR(64)  DEFAULT ''             COMMENT '维护商',
    created_by   VARCHAR(32)  DEFAULT ''             COMMENT '创建人',
    created_at   DATETIME     DEFAULT CURRENT_TIMESTAMP,
    updated_at   DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='客户表'
`).then(() => console.log('customers 表就绪'))
  .catch(e => console.log('customers 表检查:', e.code || e.message))

// 启动时自动补建缺失列
async function migrateCustomersTable() {
  try {
    const [cols] = await pool.query(`SHOW COLUMNS FROM customers`)
    const colSet = new Set(cols.map(c => c.Field))
    const adds = []
    if (!colSet.has('billing_id')) adds.push(`ALTER TABLE customers ADD COLUMN billing_id VARCHAR(64) DEFAULT '' COMMENT '计费ID' AFTER id`)
    if (!colSet.has('audit_id')) adds.push(`ALTER TABLE customers ADD COLUMN audit_id VARCHAR(64) DEFAULT '' COMMENT '审计ID' AFTER billing_id`)
    if (!colSet.has('contact_name')) adds.push(`ALTER TABLE customers ADD COLUMN contact_name VARCHAR(32) DEFAULT '' COMMENT '联系人' AFTER name`)
    for (const sql of adds) {
      try { await pool.query(sql); console.log('[migrate]', sql) } catch (e) { console.log('[migrate skip]', e.message) }
    }
  } catch (e) { console.log('[migrate customers]', e.message) }
}
migrateCustomersTable()

// 获取客户列表（支持按创建人筛选、搜索、日期筛选）
router.get('/list', async (req, res) => {
  try {
    const { createdBy, keyword, startDate, endDate, page = 1, pageSize = 20 } = req.query

    let sql = 'SELECT * FROM customers WHERE 1=1'
    const params = []

    if (createdBy) {
      sql += ' AND created_by = ?'
      params.push(createdBy)
    }

    if (keyword) {
      sql += ' AND (name LIKE ? OR company LIKE ? OR phone LIKE ? OR billing_id LIKE ? OR audit_id LIKE ? OR contact_name LIKE ? OR address LIKE ? OR vendor_name LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw, kw, kw, kw, kw, kw, kw)
    }

    if (startDate) {
      sql += ' AND DATE(created_at) >= ?'
      params.push(startDate)
    }
    if (endDate) {
      sql += ' AND DATE(created_at) <= ?'
      params.push(endDate)
    }

    sql += ' ORDER BY created_at DESC'
    sql += ' LIMIT ? OFFSET ?'
    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit
    params.push(limit, offset)

    const [rows] = await pool.query(sql, params)

    // 总数
    let countSql = 'SELECT COUNT(*) AS total FROM customers WHERE 1=1'
    const countParams = []
    if (createdBy) {
      countSql += ' AND created_by = ?'
      countParams.push(createdBy)
    }
    if (keyword) {
      countSql += ' AND (name LIKE ? OR company LIKE ? OR phone LIKE ? OR billing_id LIKE ? OR audit_id LIKE ? OR contact_name LIKE ? OR address LIKE ? OR vendor_name LIKE ?)'
      const kw = `%${keyword}%`
      countParams.push(kw, kw, kw, kw, kw, kw, kw, kw)
    }
    if (startDate) {
      countSql += ' AND DATE(created_at) >= ?'
      countParams.push(startDate)
    }
    if (endDate) {
      countSql += ' AND DATE(created_at) <= ?'
      countParams.push(endDate)
    }
    const [countRows] = await pool.query(countSql, countParams)

    res.json({ code: 200, msg: 'ok', data: { list: rows, total: countRows[0].total } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 获取客户详情
router.get('/detail/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM customers WHERE id = ?', [req.params.id])
    if (rows.length === 0) return res.json({ code: 404, msg: '客户不存在' })

    // 同时获取该客户的历史工单
    const [orders] = await pool.query(
      'SELECT * FROM orders WHERE customer_id = ? ORDER BY created_at DESC',
      [req.params.id]
    )

    res.json({ code: 200, msg: 'ok', data: { customer: rows[0], orders } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 自动同步维护商到 vendors 表（不影响客户保存流程）
async function syncVendor(vendorName) {
  if (!vendorName) return
  try {
    const [exist] = await pool.query('SELECT id FROM vendors WHERE name = ?', [vendorName])
    if (exist.length) return
    // user_id 用 'auto_' 前缀避免与真实用户ID冲突
    const userId = 'auto_' + vendorName.replace(/\s+/g, '_').substring(0, 27)
    await pool.query(
      'INSERT IGNORE INTO vendors (name, user_id, phone, remark, status) VALUES (?, ?, ?, ?, ?)',
      [vendorName, userId, '', '', 1]
    )
  } catch (e) {
    console.log('syncVendor 同步失败:', vendorName, e.message)
  }
}

// 新增客户
router.post('/create', async (req, res) => {
  try {
    const { billing_id, audit_id, name, contact_name, phone, company, address, createdBy, vendor_name } = req.body
    const vn = vendor_name || ''
    if (!billing_id || !name || !contact_name || !phone || !vn) {
      return res.json({ code: 400, msg: '计费ID、客户名称、联系人、联系电话、维护商不能为空' })
    }

    const [result] = await pool.query(
      'INSERT INTO customers (billing_id, audit_id, name, contact_name, phone, company, address, created_by, vendor_name) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [billing_id, audit_id || '', name, contact_name, phone || '', company || '', address || '', createdBy, vn]
    )
    await syncVendor(vn)
    await addLog(createdBy, 'create', 'customer', result.insertId, '新增客户：' + name)
    res.json({ code: 200, msg: '创建成功', data: { id: result.insertId } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 更新客户
router.put('/update/:id', async (req, res) => {
  try {
    const { billing_id, audit_id, name, contact_name, phone, company, address, vendor_name } = req.body
    const vn = vendor_name || ''
    await pool.query(
      'UPDATE customers SET billing_id=?, audit_id=?, name=?, contact_name=?, phone=?, company=?, address=?, vendor_name=? WHERE id=?',
      [billing_id || '', audit_id || '', name, contact_name || '', phone || '', company || '', address || '', vn, req.params.id]
    )
    await syncVendor(vn)
    await addLog('管理员', 'update', 'customer', req.params.id, '更新客户：' + name)
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 删除客户
router.delete('/delete/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM customers WHERE id = ?', [req.params.id])
    await addLog('管理员', 'delete', 'customer', req.params.id, '删除客户')
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 批量删除客户
router.post('/batch-delete', async (req, res) => {
  try {
    const { ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) return res.json({ code: 400, msg: 'ids不能为空' })
    const placeholders = ids.map(() => '?').join(',')
    await pool.query(`DELETE FROM customers WHERE id IN (${placeholders})`, ids)
    await addLog('管理员', 'delete', 'customer', 0, `批量删除客户 (${ids.length}条)`)
    res.json({ code: 200, msg: `已删除 ${ids.length} 个客户` })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
