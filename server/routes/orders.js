// server/routes/orders.js - 工单管理
const router = require('express').Router()
const pool = require('../db')
const { addLog } = require('./logs')
const { notifyOrderCreated, notifyOrderTransfer, notifyOrderStatusChange } = require('../utils/wechat')

// ====== 自动建表 ======
;(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id            INT PRIMARY KEY AUTO_INCREMENT,
        customer_id   INT          DEFAULT 0                COMMENT '关联客户ID',
        customer_name VARCHAR(64)  DEFAULT ''               COMMENT '客户名称快照',
        title         VARCHAR(128) NOT NULL                 COMMENT '工单标题',
        description   TEXT                                  COMMENT '描述详情',
        images        TEXT         NULL                     COMMENT '工单图片(JSON)',
        type          VARCHAR(20)  DEFAULT '维修'            COMMENT '工单类型',
        priority      VARCHAR(10)  DEFAULT 'medium'         COMMENT '优先级',
        status        VARCHAR(20)  DEFAULT 'pending'        COMMENT '状态',
        created_by    VARCHAR(32)  NOT NULL                 COMMENT '创建人',
        assigned_to   VARCHAR(32)  DEFAULT ''               COMMENT '指派人',
        cost          DECIMAL(10,2) NULL                    COMMENT '费用',
        vendor_name   VARCHAR(64)  DEFAULT ''               COMMENT '维护商',
        created_at    DATETIME     DEFAULT CURRENT_TIMESTAMP,
        updated_at    DATETIME     DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单表'
    `)
    console.log('[orders] orders 表就绪')
  } catch (e) { console.log('[orders] orders 表检查:', e.code || e.message) }
})()

;(async () => {
  try {
    await pool.query(`
      CREATE TABLE IF NOT EXISTS order_records (
        id         INT PRIMARY KEY AUTO_INCREMENT,
        order_id   INT          NOT NULL                   COMMENT '工单ID',
        content    TEXT         NOT NULL                   COMMENT '跟进内容',
        images     TEXT         NULL                       COMMENT '图片(JSON)',
        created_by VARCHAR(32)  NOT NULL                   COMMENT '创建人',
        created_at DATETIME     DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单跟进记录'
    `)
    console.log('[orders] order_records 表就绪')
  } catch (e) { console.log('[orders] order_records 表检查:', e.code || e.message) }
})()

// ====== 数据库迁移：自动补建缺失列（兼容旧库） ======
;(async () => {
  try {
    await pool.query("ALTER TABLE order_records ADD COLUMN images TEXT NULL AFTER content")
    console.log('[orders] 已添加 order_records.images 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[orders] images字段已存在或添加失败:', e.code)
  }
})()

;(async () => {
  try {
    await pool.query("ALTER TABLE orders ADD COLUMN cost DECIMAL(10,2) DEFAULT NULL COMMENT '费用'")
    console.log('[orders] 已添加 orders.cost 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[orders] cost字段已存在或添加失败:', e.code)
  }
})()

;(async () => {
  try {
    await pool.query("ALTER TABLE orders ADD COLUMN vendor_name VARCHAR(64) NOT NULL DEFAULT '' COMMENT '客户厂商' AFTER assigned_to")
    console.log('[orders] 已添加 orders.vendor_name 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[orders] vendor_name字段已存在或添加失败:', e.code)
  }
})()

;(async () => {
  try {
    await pool.query("ALTER TABLE orders ADD COLUMN customer_name VARCHAR(64) NOT NULL DEFAULT '' COMMENT '客户名称快照' AFTER customer_id")
    console.log('[orders] 已添加 orders.customer_name 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[orders] customer_name字段已存在或添加失败:', e.code)
  }
})()

;(async () => {
  try {
    await pool.query("ALTER TABLE orders ADD COLUMN images TEXT NULL COMMENT '工单图片(JSON数组)' AFTER description")
    console.log('[orders] 已添加 orders.images 字段')
  } catch (e) {
    if (e.code !== 'ER_DUP_FIELDNAME') console.log('[orders] images字段已存在或添加失败:', e.code)
  }
})()

// 获取工单列表
router.get('/list', async (req, res) => {
  try {
    const { createdBy, assignedTo, status, type, priority, keyword, startDate, endDate, page = 1, pageSize = 20 } = req.query

    let sql = 'SELECT * FROM orders WHERE 1=1'
    const params = []

    if (createdBy) {
      sql += ' AND created_by = ?'
      params.push(createdBy)
    }
    if (assignedTo) {
      sql += ' AND assigned_to = ?'
      params.push(assignedTo)
    }
    if (status) {
      sql += ' AND status = ?'
      params.push(status)
    }
    if (type) {
      sql += ' AND type = ?'
      params.push(type)
    }
    if (priority) {
      sql += ' AND priority = ?'
      params.push(priority)
    }
    if (keyword) {
      sql += ' AND (title LIKE ? OR customer_name LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw)
    }
    if (startDate) {
      sql += ' AND DATE(created_at) >= ?'
      params.push(startDate)
    }
    if (endDate) {
      sql += ' AND DATE(created_at) <= ?'
      params.push(endDate)
    }

    // 先查总数
    let countSql = 'SELECT COUNT(*) AS total FROM orders WHERE 1=1'
    const countParams = []
    if (createdBy) { countSql += ' AND created_by = ?'; countParams.push(createdBy) }
    if (assignedTo) { countSql += ' AND assigned_to = ?'; countParams.push(assignedTo) }
    if (status) { countSql += ' AND status = ?'; countParams.push(status) }
    if (type) { countSql += ' AND type = ?'; countParams.push(type) }
    if (priority) { countSql += ' AND priority = ?'; countParams.push(priority) }
    if (keyword) { countSql += ' AND (title LIKE ? OR customer_name LIKE ?)'; const kw = `%${keyword}%`; countParams.push(kw, kw) }
    if (startDate) { countSql += ' AND DATE(created_at) >= ?'; countParams.push(startDate) }
    if (endDate) { countSql += ' AND DATE(created_at) <= ?'; countParams.push(endDate) }
    const [countRows] = await pool.query(countSql, countParams)

    sql += ' ORDER BY created_at DESC'
    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit
    sql += ' LIMIT ? OFFSET ?'
    params.push(limit, offset)

    const [rows] = await pool.query(sql, params)
    res.json({ code: 200, msg: 'ok', data: { list: rows, total: countRows[0].total } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 获取工单详情（含跟进记录）
router.get('/detail/:id', async (req, res) => {
  try {
    const [orders] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.id])
    if (orders.length === 0) return res.json({ code: 404, msg: '工单不存在' })

    const [records] = await pool.query(
      'SELECT * FROM order_records WHERE order_id = ? ORDER BY created_at DESC',
      [req.params.id]
    )

    res.json({ code: 200, msg: 'ok', data: { order: orders[0], records } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 新建工单
router.post('/create', async (req, res) => {
  try {
    const { customerId, customerName, title, description, images, type, priority, status, createdBy, assignedTo, cost, vendorName } = req.body
    if (!title || !customerName || !createdBy) {
      return res.json({ code: 400, msg: '必填字段不能为空' })
    }
    let custId = customerId || 0

    // 自动创建/关联客户：如果客户名不存在于客户表中，则自动新增
    if (!custId) {
      const [existing] = await pool.query('SELECT id FROM customers WHERE name = ? LIMIT 1', [customerName])
      if (existing.length > 0) {
        custId = existing[0].id
      } else {
        const [custResult] = await pool.query(
          'INSERT INTO customers (name, phone, company, address, created_by, vendor_name) VALUES (?, ?, ?, ?, ?, ?)',
          [customerName, '', '', '', createdBy, vendorName || '']
        )
        custId = custResult.insertId
      }
    }

    const imageJson = Array.isArray(images) && images.length ? JSON.stringify(images) : null
    const [result] = await pool.query(
      `INSERT INTO orders (customer_id, customer_name, title, description, images, type, priority, status, created_by, assigned_to, cost, vendor_name)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [custId, customerName, title, description || '', imageJson, type || '维修', priority || 'medium', status || 'pending', createdBy, assignedTo || createdBy, cost || null, vendorName || '']
    )

    const orderId = result.insertId

    // 自动通知所有主管和新工单指派人
    await notifySupervisors(orderId, title, type, priority, customerName, createdBy, assignedTo || createdBy)
    // 微信服务通知
    notifyOrderCreated(customerName, title, type, priority, createdBy, orderId)
    // 操作日志
    addLog(createdBy, 'create', 'order', orderId, `创建工单: ${title} (客户: ${customerName})`)

    res.json({ code: 200, msg: '创建成功', data: { id: orderId } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 更新工单
router.put('/update/:id', async (req, res) => {
  try {
    const { title, description, images, type, priority, status, assignedTo, cost, vendorName, customerName } = req.body
    const [oldOrder] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.id])
    let custId = req.body.customerId || 0

    // 编辑时如果改了客户名，也自动同步到客户表
    const finalCustomerName = customerName || oldOrder[0]?.customer_name || ''
    if (!custId && finalCustomerName) {
      const [existing] = await pool.query('SELECT id FROM customers WHERE name = ? LIMIT 1', [finalCustomerName])
      if (existing.length > 0) {
        custId = existing[0].id
      } else {
        const [custResult] = await pool.query(
          'INSERT INTO customers (name, phone, company, address, created_by, vendor_name) VALUES (?, ?, ?, ?, ?, ?)',
          [finalCustomerName, '', '', '', req.body.operator || 'system', vendorName || '']
        )
        custId = custResult.insertId
      }
    }

    const imageJson = images !== undefined ? (Array.isArray(images) && images.length ? JSON.stringify(images) : null) : undefined
    if (oldOrder.length > 0) {
      const updateFields = ['title=?, description=?, type=?, priority=?, status=?, assigned_to=?, cost=?, vendor_name=?, customer_id=?, customer_name=?']
      const updateParams = [title, description || '', type, priority, status, assignedTo, cost || null, vendorName || '', custId, finalCustomerName]
      if (imageJson !== undefined) {
        updateFields.push('images=?')
        updateParams.push(imageJson)
      }
      updateParams.push(req.params.id)
      await pool.query(`UPDATE orders SET ${updateFields.join(', ')} WHERE id=?`, updateParams)

      addLog(req.body.operator || 'system', 'update', 'order', req.params.id,
        `更新工单: ${title}`)
    }
    res.json({ code: 200, msg: '更新成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 修改工单状态
router.put('/status/:id', async (req, res) => {
  try {
    const { status, operator } = req.body
    const [oldOrder] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.id])
    await pool.query('UPDATE orders SET status=? WHERE id=?', [status, req.params.id])

    if (oldOrder.length > 0) {
      const oldStatus = oldOrder[0].status
      addLog(operator || 'system', 'status_change', 'order', req.params.id,
        `状态变更: ${oldStatus} -> ${status}`)
      // 微信通知：状态变更通知工单创建人
      const targetUser = oldOrder[0].created_by
      notifyOrderStatusChange(oldOrder[0].title, status, targetUser, req.params.id, operator || 'system')
    }
    res.json({ code: 200, msg: '状态更新成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 添加工单跟进记录（支持图片）
router.post('/record/add', async (req, res) => {
  try {
    const { orderId, content, createdBy, images } = req.body
    if (!orderId || !content || !createdBy) return res.json({ code: 400, msg: '参数不完整' })

    const imagesJson = Array.isArray(images) && images.length > 0 ? JSON.stringify(images) : null

    await pool.query(
      'INSERT INTO order_records (order_id, content, images, created_by) VALUES (?, ?, ?, ?)',
      [orderId, content, imagesJson, createdBy]
    )

    // 更新工单时间戳
    await pool.query('UPDATE orders SET updated_at=NOW() WHERE id=?', [orderId])

    res.json({ code: 200, msg: '跟进记录添加成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 删除工单
router.delete('/delete/:id', async (req, res) => {
  try {
    const [oldOrder] = await pool.query('SELECT * FROM orders WHERE id = ?', [req.params.id])
    await pool.query('DELETE FROM order_records WHERE order_id = ?', [req.params.id])
    await pool.query('DELETE FROM orders WHERE id = ?', [req.params.id])
    if (oldOrder.length > 0) {
      addLog(req.body.operator || req.query.operator || 'system', 'delete', 'order', req.params.id,
        `删除工单: ${oldOrder[0].title}`)
    }
    res.json({ code: 200, msg: '删除成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 批量删除工单
router.post('/batch-delete', async (req, res) => {
  try {
    const { ids } = req.body
    if (!Array.isArray(ids) || ids.length === 0) return res.json({ code: 400, msg: 'ids不能为空' })
    const placeholders = ids.map(() => '?').join(',')
    // 同时删除关联的跟进记录
    await pool.query(`DELETE FROM order_records WHERE order_id IN (${placeholders})`, ids)
    await pool.query(`DELETE FROM orders WHERE id IN (${placeholders})`, ids)
    await addLog('管理员', 'delete', 'order', 0, `批量删除工单 (${ids.length}条)`)
    res.json({ code: 200, msg: `已删除 ${ids.length} 个工单` })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 转交工单
router.post('/transfer', async (req, res) => {
  try {
    const { orderId, toUser, fromUser } = req.body
    if (!orderId || !toUser) return res.json({ code: 400, msg: '参数不完整' })

    const [oldOrder] = await pool.query('SELECT * FROM orders WHERE id = ?', [orderId])
    if (oldOrder.length === 0) return res.json({ code: 404, msg: '工单不存在' })

    await pool.query('UPDATE orders SET assigned_to = ?, updated_at = NOW() WHERE id = ?', [toUser, orderId])

    // 发送站内消息
    await pool.query(
      'INSERT INTO messages (type, title, content, order_id, recipient) VALUES (?, ?, ?, ?, ?)',
      ['transfer', '工单转交通知', `${fromUser} 已将工单【${oldOrder[0].title}】转交给您，请及时处理`, orderId, toUser]
    )

    // 微信服务通知
    notifyOrderTransfer(oldOrder[0].title, toUser, fromUser, orderId)

    // 操作日志
    addLog(fromUser, 'transfer', 'order', orderId,
      `转交工单: ${oldOrder[0].title} -> ${toUser}`)

    res.json({ code: 200, msg: '转交成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router

// 自动通知主管和新工单指派人
async function notifySupervisors(orderId, title, type, priority, customerName, createdBy, assignedTo) {
  try {
    // 查询所有启用的主管（含admin角色），兜底通知所有用户
    let supervisorNames = []
    try {
      const [rows] = await pool.query(
        "SELECT name FROM users WHERE role IN ('supervisor', 'admin') AND status = 1"
      )
      supervisorNames = rows.map(s => s.name)
    } catch (e) {
      // role 列不存在时兜底
      console.log('[订单通知] role列查询失败，兜底通知所有用户:', e.code || e.message)
      try {
        const [rows] = await pool.query("SELECT name FROM users WHERE 1=1")
        supervisorNames = rows.map(s => s.name)
      } catch (e2) {
        supervisorNames = ['admin']
      }
    }

    // 如果没有查到任何主管或admin，则通知所有用户（排除创建者）
    if (supervisorNames.length === 0 || (supervisorNames.length === 1 && supervisorNames[0] === createdBy)) {
      try {
        const [rows] = await pool.query("SELECT name FROM users WHERE name != ?", [createdBy])
        supervisorNames = [...supervisorNames, ...rows.map(s => s.name)]
      } catch (e) {
        // ignore
      }
    }

    console.log('[订单通知] 通知目标:', supervisorNames)

    const typeMap = { '维修': '维修', '安装': '安装', '投诉': '投诉', '咨询': '咨询', '其他': '其他' }
    const priorityMap = { 'high': '紧急', 'medium': '普通', 'low': '低' }
    const msgTitle = `新工单提醒：${title}`
    const msgContent = `客户${customerName}，类型${typeMap[type] || type}，优先级${priorityMap[priority] || priority}，由 ${createdBy} 创建`

    const notified = new Set()

    // 通知所有主管（排除创建者本人）
    for (const name of supervisorNames) {
      if (name !== createdBy && !notified.has(name)) {
        await pool.query(
          'INSERT INTO messages (type, title, content, order_id, recipient) VALUES (?, ?, ?, ?, ?)',
          ['order_notify', msgTitle, msgContent, orderId, name]
        )
        notified.add(name)
      }
    }

    // 同步通知 PC 后端 admin 账号
    if (!notified.has('admin')) {
      await pool.query(
        'INSERT INTO messages (type, title, content, order_id, recipient) VALUES (?, ?, ?, ?, ?)',
        ['order_notify', msgTitle, msgContent, orderId, 'admin']
      )
      notified.add('admin')
    }

    // 如果指派人不是创建者且不是主管，也通知指派人
    if (assignedTo !== createdBy && !supervisorNames.includes(assignedTo) && !notified.has(assignedTo)) {
      await pool.query(
        'INSERT INTO messages (type, title, content, order_id, recipient) VALUES (?, ?, ?, ?, ?)',
        ['order_assign', `新工单指派：${title}`, `您有一个新工单指派，客户${customerName}，由 ${createdBy} 创建`, orderId, assignedTo]
      )
      notified.add(assignedTo)
    }

    console.log(`[订单通知] 工单#${orderId} 已通知 ${notified.size} 人:`, [...notified])
  } catch (err) {
    console.error('[订单通知] 发送失败:', err.message, err.stack)
  }
}
