// server/routes/admin.js - PC后台管理认证
const router = require('express').Router()
const crypto = require('crypto')
const config = require('../config')

// 存储已登录的token（生产环境建议用Redis）
const tokenStore = new Map()

// 最后登录时间
let lastLoginAt = null

// 生成token
function generateToken(username) {
  const token = crypto.randomBytes(32).toString('hex')
  tokenStore.set(token, {
    username,
    loginAt: new Date().toISOString(),
    // token有效期24小时
    expiresAt: Date.now() + 24 * 60 * 60 * 1000
  })
  return token
}

// 验证token中间件
function authMiddleware(req, res, next) {
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  if (!token) {
    return res.json({ code: 401, msg: '未登录，请先登录' })
  }
  const session = tokenStore.get(token)
  if (!session) {
    return res.json({ code: 401, msg: '登录已过期，请重新登录' })
  }
  if (Date.now() > session.expiresAt) {
    tokenStore.delete(token)
    return res.json({ code: 401, msg: '登录已过期，请重新登录' })
  }
  req.adminUser = session
  next()
}

// 管理员登录
router.post('/login', (req, res) => {
  const { username, password } = req.body
  if (!username || !password) {
    return res.json({ code: 400, msg: '请输入用户名和密码' })
  }
  if (username !== config.adminUser || password !== config.adminPassword) {
    return res.json({ code: 401, msg: '用户名或密码错误' })
  }
  const token = generateToken(username)
  const prevLogin = lastLoginAt
  lastLoginAt = new Date().toISOString()
  res.json({
    code: 200,
    msg: '登录成功',
    data: { token, username, role: 'admin', lastLoginAt: prevLogin }
  })
})

// 验证登录状态
router.get('/check', authMiddleware, (req, res) => {
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  const session = tokenStore.get(token)
  res.json({
    code: 200, msg: 'ok',
    data: {
      username: req.adminUser.username,
      loginAt: session?.loginAt || null,
      expiresAt: session ? new Date(session.expiresAt).toISOString() : null,
      lastLoginAt
    }
  })
})

// 获取当前会话信息
router.get('/session-info', authMiddleware, (req, res) => {
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  const session = tokenStore.get(token)
  const allSessions = []
  tokenStore.forEach((s, t) => {
    if (s.username === req.adminUser.username) {
      allSessions.push({
        token: t.substring(0, 16) + '...',
        loginAt: s.loginAt,
        expiresAt: new Date(s.expiresAt).toISOString(),
        isCurrent: t === token
      })
    }
  })
  res.json({
    code: 200, msg: 'ok',
    data: {
      username: req.adminUser.username,
      role: 'admin',
      currentSession: {
        loginAt: session?.loginAt || null,
        expiresAt: session ? new Date(session.expiresAt).toISOString() : null,
        remainingMinutes: session ? Math.round((session.expiresAt - Date.now()) / 60000) : 0
      },
      lastLoginAt,
      activeSessionCount: allSessions.length
    }
  })
})

// 退出登录
router.post('/logout', authMiddleware, (req, res) => {
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  tokenStore.delete(token)
  res.json({ code: 200, msg: '已退出' })
})

// 修改管理员密码（持久化到配置文件）
router.post('/change-password', authMiddleware, (req, res) => {
  const { oldPassword, newPassword } = req.body
  if (!oldPassword || !newPassword) {
    return res.json({ code: 400, msg: '请输入旧密码和新密码' })
  }
  if (oldPassword !== config.adminPassword) {
    return res.json({ code: 400, msg: '旧密码不正确' })
  }
  if (newPassword.length < 6) {
    return res.json({ code: 400, msg: '新密码不能少于6位' })
  }
  config.adminPassword = newPassword
  saveConfig()
  res.json({ code: 200, msg: '密码修改成功' })
})

// 修改管理员用户名
router.post('/change-username', authMiddleware, (req, res) => {
  const { newUsername, password } = req.body
  if (!newUsername || !password) {
    return res.json({ code: 400, msg: '请输入新用户名和当前密码' })
  }
  if (password !== config.adminPassword) {
    return res.json({ code: 400, msg: '密码不正确' })
  }
  if (newUsername.length < 2) {
    return res.json({ code: 400, msg: '用户名不能少于2个字符' })
  }
  if (newUsername === config.adminUser) {
    return res.json({ code: 400, msg: '新用户名与当前用户名相同' })
  }
  const oldUsername = config.adminUser
  config.adminUser = newUsername
  saveConfig()
  // 更新当前session的用户名
  const token = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  const session = tokenStore.get(token)
  if (session) session.username = newUsername
  res.json({ code: 200, msg: '用户名修改成功', data: { username: newUsername, oldUsername } })
})

// 将所有在线会话强制下线（踢掉其他设备）
router.post('/logout-all', authMiddleware, (req, res) => {
  const currentToken = req.headers['authorization']?.replace('Bearer ', '') || req.query.token
  let count = 0
  tokenStore.forEach((s, t) => {
    if (s.username === req.adminUser.username && t !== currentToken) {
      tokenStore.delete(t)
      count++
    }
  })
  res.json({ code: 200, msg: `已将 ${count} 个其他会话下线`, data: { count } })
})

// 保存配置到文件
function saveConfig() {
  const fs = require('fs')
  const path = require('path')
  const configPath = path.join(__dirname, '..', 'config.js')
  const content = `// MySQL 数据库配置
module.exports = {
  host: '${config.host}',
  port: ${config.port},
  user: '${config.user}',
  password: '${config.password}',
  database: '${config.database}',
  // 连接池配置
  connectionLimit: ${config.connectionLimit},
  waitForConnections: ${config.waitForConnections},
  queueLimit: ${config.queueLimit},
  // 管理员账号（PC后台登录用）
  adminUser: '${config.adminUser}',
  adminPassword: '${config.adminPassword}',
  // JWT 密钥（生产环境请更换为复杂随机字符串）
  jwtSecret: '${config.jwtSecret}'
}
`
  fs.writeFileSync(configPath, content, 'utf-8')
}

module.exports = { router, authMiddleware }
