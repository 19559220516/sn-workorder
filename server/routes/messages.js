// server/routes/messages.js - 消息通知
const router = require('express').Router()
const pool = require('../db')

// 自动建表
pool.query(`
  CREATE TABLE IF NOT EXISTS messages (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    type        VARCHAR(30)   NOT NULL DEFAULT 'system' COMMENT '类型',
    title       VARCHAR(128)  NOT NULL              COMMENT '标题',
    content     VARCHAR(512)  DEFAULT ''            COMMENT '内容',
    order_id    INT           DEFAULT NULL          COMMENT '关联工单ID',
    recipient   VARCHAR(32)   NOT NULL              COMMENT '接收人',
    is_read     TINYINT       NOT NULL DEFAULT 0    COMMENT '已读: 1=是 0=否',
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_recipient (recipient)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息通知表'
`).then(() => console.log('messages 表就绪'))
  .catch(e => console.log('messages 表检查:', e.code || e.message))

// 自动清理超过15天的消息
function cleanOldMessages() {
  pool.query("DELETE FROM messages WHERE created_at < NOW() - INTERVAL 15 DAY")
    .then(([result]) => {
      if (result && result.affectedRows > 0) {
        console.log(`[消息清理] 已删除 ${result.affectedRows} 条超过15天的旧消息`)
      }
    })
    .catch(e => console.log('[消息清理] 执行出错:', e.code || e.message))
}

// 服务启动后先执行一次，然后每1小时自动执行
setTimeout(cleanOldMessages, 10000)  // 延迟10秒等数据库就绪
setInterval(cleanOldMessages, 60 * 60 * 1000)

// 获取消息列表（支持 JOIN 工单表筛选：时间、工单类型、进度、维护商）
router.get('/list', async (req, res) => {
  try {
    const { recipient, page = 1, pageSize = 50, startDate, endDate, orderType, orderStatus, vendorName } = req.query
    if (!recipient) return res.json({ code: 400, msg: '缺少接收人参数' })

    const limit = parseInt(pageSize)
    const offset = (parseInt(page) - 1) * limit
    const params = [recipient]

    // 动态构建 WHERE 条件（JOIN orders 表以支持按工单属性筛选）
    let whereExtra = ''
    if (startDate) { whereExtra += ' AND m.created_at >= ?'; params.push(startDate) }
    if (endDate) { whereExtra += ' AND m.created_at <= ?'; params.push(endDate) }
    if (orderType) { whereExtra += ' AND o.type = ?'; params.push(orderType) }
    if (orderStatus) { whereExtra += ' AND o.status = ?'; params.push(orderStatus) }
    if (vendorName) { whereExtra += ' AND o.vendor_name = ?'; params.push(vendorName) }

    const sql = `
      SELECT m.*, o.type AS order_type, o.status AS order_status, o.vendor_name AS order_vendor
      FROM messages m
      LEFT JOIN orders o ON m.order_id = o.id
      WHERE m.recipient = ?${whereExtra}
      ORDER BY m.created_at DESC
      LIMIT ? OFFSET ?`

    params.push(limit, offset)
    const [rows] = await pool.query(sql, params)

    // 未读数（不受筛选条件影响）
    const [unread] = await pool.query(
      'SELECT COUNT(*) AS count FROM messages WHERE recipient = ? AND is_read = 0',
      [recipient]
    )

    // 返回可用的筛选选项
    // 工单类型始终返回全部5种标准类型（不管数据中是否存在）
    const allOrderTypes = ['维修', '安装', '保养', '检测', '其他']
    const [statusOptions] = await pool.query(
      'SELECT DISTINCT o.status AS value FROM messages m JOIN orders o ON m.order_id = o.id WHERE m.recipient = ? AND o.status IS NOT NULL AND o.status != \'\'',
      [recipient]
    )
    const [vendorOptions] = await pool.query(
      'SELECT DISTINCT o.vendor_name AS value FROM messages m JOIN orders o ON m.order_id = o.id WHERE m.recipient = ? AND o.vendor_name IS NOT NULL AND o.vendor_name != \'\'',
      [recipient]
    )

    res.json({
      code: 200, msg: 'ok',
      data: {
        list: rows,
        unreadCount: unread[0].count,
        filters: {
          orderTypes: allOrderTypes,
          orderStatuses: statusOptions.map(r => r.value),
          vendors: vendorOptions.map(r => r.value)
        }
      }
    })
  } catch (err) {
    console.error('[消息列表] 查询失败:', err.message)
    res.json({ code: 500, msg: err.message })
  }
})

// 标记已读
router.put('/read/:id', async (req, res) => {
  try {
    await pool.query('UPDATE messages SET is_read = 1 WHERE id = ?', [req.params.id])
    res.json({ code: 200, msg: 'ok' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 全部标记已读
router.put('/read-all', async (req, res) => {
  try {
    const { recipient } = req.body
    if (!recipient) return res.json({ code: 400, msg: '缺少接收人' })
    await pool.query('UPDATE messages SET is_read = 1 WHERE recipient = ?', [recipient])
    res.json({ code: 200, msg: 'ok' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 发送消息
router.post('/send', async (req, res) => {
  try {
    const { type, title, content, orderId, recipient } = req.body
    if (!type || !title || !recipient) return res.json({ code: 400, msg: '参数不完整' })

    await pool.query(
      'INSERT INTO messages (type, title, content, order_id, recipient) VALUES (?, ?, ?, ?, ?)',
      [type, title, content || '', orderId || null, recipient]
    )
    res.json({ code: 200, msg: '发送成功' })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
