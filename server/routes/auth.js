// server/routes/auth.js - 登录认证（MySQL版）
const express = require('express')
const axios = require('axios')
const pool = require('../db')

const router = express.Router()

const WECHAT_APPID = ''   // 填写你的小程序 AppID
const WECHAT_SECRET = ''  // 填写你的小程序 AppSecret

// 自动建表
pool.query(`
  CREATE TABLE IF NOT EXISTS users (
    id       INT AUTO_INCREMENT PRIMARY KEY,
    openid   VARCHAR(64)  NOT NULL UNIQUE  COMMENT '微信openid',
    name     VARCHAR(32)  DEFAULT ''       COMMENT '真实姓名',
    phone    VARCHAR(20)  DEFAULT ''       COMMENT '手机号',
    status   TINYINT      DEFAULT 1        COMMENT '状态 1启用 0禁用',
    user_status VARCHAR(10) DEFAULT 'offline' COMMENT '用户在线状态: online=在线 offline=离线',
    created_at DATETIME   DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME   DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表'
`).then(() => {
  console.log('users 表就绪')
  // 迁移：为已有表添加 user_status 列（忽略已存在的错误）
  return pool.query("ALTER TABLE users ADD COLUMN user_status VARCHAR(10) DEFAULT 'offline' COMMENT '用户在线状态'")
    .then(() => console.log('user_status 列已添加'))
    .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') console.log('user_status 迁移:', e.code || e.message) })
}).catch(e => console.log('users 表检查:', e.code || e.message))

// 迁移：为已有表添加 avatar 列
pool.query("ALTER TABLE users ADD COLUMN avatar VARCHAR(255) DEFAULT '' COMMENT '头像URL'")
  .then(() => console.log('users.avatar 列已添加'))
  .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') console.log('avatar 迁移:', e.code || e.message) })

// 迁移：为已有表添加 role 列
pool.query("ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'user' COMMENT '角色: user=普通用户, supervisor=主管, admin=管理员'")
  .then(() => console.log('users.role 列已添加'))
  .catch(e => { if (e.code !== 'ER_DUP_FIELDNAME') console.log('role 迁移:', e.code || e.message) })

// POST /api/auth/login - 微信登录
router.post('/login', async (req, res) => {
  try {
    const { code, dev_openid } = req.body
    if (!code) return res.json({ code: 400, msg: '缺少code参数' })

    let openid = ''
    // 尝试调用微信接口获取 openid
    if (WECHAT_APPID && WECHAT_SECRET) {
      try {
        const wxRes = await axios.get('https://api.weixin.qq.com/sns/jscode2session', {
          params: { appid: WECHAT_APPID, secret: WECHAT_SECRET, js_code: code, grant_type: 'authorization_code' }
        })
        if (wxRes.data.openid) {
          openid = wxRes.data.openid
        }
      } catch (e) {
        console.log('微信接口调用失败，使用模拟openid')
      }
    }
    if (!openid) {
      // 开发环境：优先使用前端传来的已保存 openid，确保同一用户多次登录不创建新记录
      if (dev_openid) {
        openid = dev_openid
        console.log('使用已保存的 dev_openid:', openid)
      } else {
        // 首次登录：生成一个固定前缀的开发 openid，确保下次可复用
        openid = 'wx_dev_' + code.replace(/[^a-zA-Z0-9]/g, '').slice(0, 20)
        console.log('开发模式新 openid:', openid)
      }
    }

    // 查找或创建用户
    let [users] = await pool.query('SELECT id, openid, name, phone, avatar, user_status FROM users WHERE openid = ?', [openid])
    if (users.length === 0) {
      // 新用户：默认离线，登录后设为在线
      await pool.query("INSERT INTO users (openid, name, user_status) VALUES (?, ?, 'offline')", [openid, '微信用户'])
      const [newUser] = await pool.query('SELECT id, openid, name, phone, avatar, user_status FROM users WHERE openid = ?', [openid])
      if (newUser.length) users = newUser
    }
    // 登录成功统一设为在线
    await pool.query("UPDATE users SET user_status = 'online' WHERE openid = ?", [openid])
    users[0].user_status = 'online'

    res.json({
      code: 200,
      msg: 'ok',
      data: users[0]
    })
  } catch (err) {
    console.error('登录错误:', err)
    res.json({ code: 500, msg: err.message })
  }
})

// POST /api/auth/update-profile - 更新用户资料（姓名+电话）
router.post('/update-profile', async (req, res) => {
  try {
    const { openid, name, phone, avatar } = req.body
    if (!openid) return res.json({ code: 400, msg: '缺少openid参数' })
    if (!name || !name.trim()) return res.json({ code: 400, msg: '姓名不能为空' })
    if (!phone || !/^1[3-9]\d{9}$/.test(phone)) return res.json({ code: 400, msg: '请输入正确的手机号' })

    const fields = ['name = ?', 'phone = ?']
    const values = [name.trim(), phone.trim()]
    if (avatar !== undefined) {
      fields.push('avatar = ?')
      values.push(avatar)
    }
    values.push(openid)
    await pool.query(`UPDATE users SET ${fields.join(', ')} WHERE openid = ?`, values)

    const [users] = await pool.query('SELECT id, openid, name, phone, avatar, user_status FROM users WHERE openid = ?', [openid])
    res.json({
      code: 200,
      msg: '更新成功',
      data: users[0]
    })
  } catch (err) {
    console.error('更新资料错误:', err)
    res.json({ code: 500, msg: err.message })
  }
})

// POST /api/auth/update-status - 切换用户在线状态
router.post('/update-status', async (req, res) => {
  try {
    const { openid, user_status } = req.body
    if (!openid) return res.json({ code: 400, msg: '缺少openid参数' })
    if (!['online', 'offline'].includes(user_status)) {
      return res.json({ code: 400, msg: '状态值无效，仅支持 online/offline' })
    }

    await pool.query('UPDATE users SET user_status = ? WHERE openid = ?', [user_status, openid])

    const [users] = await pool.query('SELECT id, openid, name, phone, avatar, user_status FROM users WHERE openid = ?', [openid])
    res.json({
      code: 200,
      msg: user_status === 'online' ? '已切换为在线' : '已切换为离线',
      data: users[0]
    })
  } catch (err) {
    console.error('更新状态错误:', err)
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
