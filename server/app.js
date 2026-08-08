// server/app.js - Express 后端入口

// 加载 .env 环境变量（生产环境配置，不要提交到 Git）
try { require('dotenv').config() } catch (_) {}

const express = require('express')
const cors = require('cors')
const path = require('path')

const app = express()
app.use(cors())
app.use(express.json({ limit: '10mb' }))

// 静态文件：导出下载 + 上传图片
app.use('/exports', express.static(path.join(__dirname, 'exports')))
app.use('/uploads', express.static(path.join(__dirname, 'uploads')))

// PC后台管理页面（静态文件）
app.use('/admin', express.static(path.join(__dirname, '..', 'web-admin')))

// 项目展示原型页面
app.use('/prototype', express.static(path.join(__dirname, '..', 'prototype')))

// 权限中间件：自动识别用户角色
const { roleMiddleware } = require('./routes/permissions')
app.use('/api', roleMiddleware)

// 自动初始化数据库表
const pool = require('./db')

// 1. role_applications 表
pool.query(`
  CREATE TABLE IF NOT EXISTS role_applications (
    id            INT PRIMARY KEY AUTO_INCREMENT,
    openid        VARCHAR(64)   NOT NULL,
    user_name     VARCHAR(32)   NOT NULL,
    apply_role    VARCHAR(20)   NOT NULL,
    reason        VARCHAR(255)  DEFAULT '',
    status        VARCHAR(20)   NOT NULL DEFAULT 'pending',
    reviewed_by   VARCHAR(32)   DEFAULT NULL,
    review_remark VARCHAR(255)  DEFAULT '',
    reviewed_at   DATETIME      DEFAULT NULL,
    created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_openid  (openid),
    INDEX idx_status  (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
`).then(() => console.log('role_applications 表就绪'))
  .catch(e => console.log('role_applications 表检查:', e.message))

// 2. vendors 表
pool.query(`
  CREATE TABLE IF NOT EXISTS vendors (
    id          INT PRIMARY KEY AUTO_INCREMENT,
    name        VARCHAR(64)   NOT NULL              COMMENT '维护商名称',
    user_id     VARCHAR(32)   NOT NULL UNIQUE       COMMENT '用户ID',
    phone       VARCHAR(20)   DEFAULT ''            COMMENT '联系电话',
    remark      VARCHAR(255)  DEFAULT ''            COMMENT '备注',
    status      TINYINT       NOT NULL DEFAULT 1    COMMENT '状态: 1启用 0禁用',
    created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX idx_user_id (user_id),
    INDEX idx_status  (status)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='维护商表'
`).then(() => console.log('vendors 表就绪'))
  .catch(e => console.log('vendors 表检查:', e.message))

// 3. 给 users 表增加 remark 字段
pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS remark VARCHAR(255) DEFAULT '' COMMENT '备注'`)
  .then(() => console.log('users.remark 字段就绪'))
  .catch(e => console.log('users.remark 字段检查:', e.code || e.message))

// 4. 给 customers 表增加 vendor_name 字段
pool.query(`ALTER TABLE customers ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(64) DEFAULT '' COMMENT '维护商'`)
  .then(() => console.log('customers.vendor_name 字段就绪'))
  .catch(e => console.log('customers.vendor_name 字段检查:', e.code || e.message))

// 5. 给 orders 表增加 cost / vendor_name 字段
pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS cost DECIMAL(10,2) DEFAULT NULL COMMENT '费用'`)
  .then(() => console.log('orders.cost 字段就绪'))
  .catch(e => console.log('orders.cost 字段检查:', e.code || e.message))
pool.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS vendor_name VARCHAR(64) DEFAULT '' COMMENT '维护商名称'`)
  .then(() => console.log('orders.vendor_name 字段就绪'))
  .catch(e => console.log('orders.vendor_name 字段检查:', e.code || e.message))

// 路由
const { router: adminRouter, authMiddleware } = require('./routes/admin')
app.use('/api/admin', adminRouter)
app.use('/api/auth',      require('./routes/auth'))
app.use('/api/customers', require('./routes/customers'))
app.use('/api/orders',    require('./routes/orders'))
app.use('/api/messages',  require('./routes/messages'))
app.use('/api/statistics',require('./routes/statistics'))
app.use('/api/export',    require('./routes/export'))
app.use('/api/upload',    require('./routes/upload'))
app.use('/api/users',     require('./routes/users'))
app.use('/api/vendors',   require('./routes/vendors'))
app.use('/api/logs',      require('./routes/logs').router)
app.use('/api/permissions', require('./routes/permissions').router)

// 全局错误处理（兜底，防止 HTML 错误页面）
app.use((err, req, res, next) => {
  console.error('[全局错误]', err.message || err)
  res.json({ code: 500, msg: err.message || '服务器内部错误' })
})

const PORT = 3000
// 绑定 0.0.0.0 才能让局域网其他设备（真机）访问
app.listen(PORT, '0.0.0.0', () => {
  console.log(`后端服务已启动: http://localhost:${PORT}`)
  console.log(`局域网地址: http://${getLocalIP()}:${PORT}`)
  console.log(`PC后台管理: http://localhost:${PORT}/admin`)
})

// 获取本机局域网 IP
function getLocalIP() {
  const os = require('os')
  const interfaces = os.networkInterfaces()
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return iface.address
      }
    }
  }
  return '127.0.0.1'
}
