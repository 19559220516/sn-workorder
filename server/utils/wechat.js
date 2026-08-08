// server/utils/wechat.js - 微信服务通知推送
// 依赖微信小程序的 subscribeMessage 接口
const https = require('https')

// 微信小程序配置（需在微信公众平台获取）
const WECHAT_CONFIG = {
  appid: '你的小程序AppID',         // TODO: 替换为实际 AppID
  secret: '你的小程序AppSecret',     // TODO: 替换为实际 AppSecret
  // 订阅消息模板ID（需在微信公众平台申请并审核通过）
  templates: {
    order_created: '模板ID1',       // 新工单通知
    order_transfer: '模板ID2',      // 工单转交通知
    order_status: '模板ID3'         // 工单状态变更通知
  }
}

// 缓存 access_token（微信限制每日调用次数）
let tokenCache = {
  token: '',
  expiresAt: 0
}

// 获取 access_token
async function getAccessToken() {
  // 如果缓存未过期，直接返回
  if (tokenCache.token && Date.now() < tokenCache.expiresAt) {
    return tokenCache.token
  }

  return new Promise((resolve, reject) => {
    const url = `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${WECHAT_CONFIG.appid}&secret=${WECHAT_CONFIG.secret}`

    https.get(url, (res) => {
      let data = ''
      res.on('data', chunk => data += chunk)
      res.on('end', () => {
        try {
          const result = JSON.parse(data)
          if (result.access_token) {
            tokenCache = {
              token: result.access_token,
              // 提前5分钟过期，安全余量
              expiresAt: Date.now() + (result.expires_in - 300) * 1000
            }
            console.log('[微信API] access_token 已刷新, 有效期:', result.expires_in, '秒')
            resolve(result.access_token)
          } else {
            console.error('[微信API] 获取access_token失败:', result)
            reject(new Error(result.errmsg || '获取access_token失败'))
          }
        } catch (e) {
          reject(e)
        }
      })
    }).on('error', reject)
  })
}

// 发送订阅消息
async function sendSubscribeMessage(openid, templateId, data, page = '') {
  // 如果未配置 AppID，跳过发送（开发调试阶段）
  if (WECHAT_CONFIG.appid === '你的小程序AppID') {
    console.log('[微信通知] 未配置AppID，跳过真实发送。模拟发送:', { openid, templateId, data, page })
    return { success: true, msg: '已跳过（AppID未配置）' }
  }

  try {
    const accessToken = await getAccessToken()
    const postData = JSON.stringify({
      touser: openid,
      template_id: templateId,
      page: page,
      data: data,
      miniprogram_state: 'formal'  // formal=正式版 trial=体验版 developer=开发版
    })

    return new Promise((resolve, reject) => {
      const url = `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${accessToken}`
      const urlObj = new URL(url)
      const req = https.request({
        hostname: urlObj.hostname,
        path: urlObj.pathname + urlObj.search,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(postData)
        }
      }, (res) => {
        let result = ''
        res.on('data', chunk => result += chunk)
        res.on('end', () => {
          const body = JSON.parse(result)
          if (body.errcode === 0) {
            console.log('[微信通知] 发送成功')
            resolve({ success: true, msg: '发送成功' })
          } else {
            console.error('[微信通知] 发送失败:', body)
            resolve({ success: false, msg: body.errmsg, code: body.errcode })
          }
        })
      })
      req.on('error', reject)
      req.write(postData)
      req.end()
    })
  } catch (err) {
    console.error('[微信通知] 发送异常:', err.message)
    return { success: false, msg: err.message }
  }
}

// 获取用户 openid（根据用户名查询）
async function getUserOpenid(userName) {
  const pool = require('../db')
  try {
    const [rows] = await pool.query('SELECT openid FROM users WHERE name = ? AND status = 1', [userName])
    if (rows.length > 0) return rows[0].openid
  } catch (err) {
    console.error('[微信通知] 查询openid失败:', err.message)
  }
  return null
}

// 发送工单创建通知
async function notifyOrderCreated(customerName, title, type, priority, createdBy, orderId) {
  if (WECHAT_CONFIG.templates.order_created === '模板ID1') {
    console.log('[微信通知] 模板ID未配置，跳过真实发送')
    return
  }
  // 通知所有用户
  const pool = require('../db')
  const [users] = await pool.query(
    "SELECT openid, name FROM users WHERE status = 1 AND name != ?",
    [createdBy]
  )
  for (const s of users) {
    if (!s.openid || s.openid.startsWith('wx_')) continue // 跳过测试账号
    await sendSubscribeMessage(s.openid, WECHAT_CONFIG.templates.order_created, {
      thing1: { value: title.substring(0, 20) },
      thing2: { value: customerName.substring(0, 20) },
      thing3: { value: type.substring(0, 20) },
      thing4: { value: priority === 'high' ? '紧急' : priority === 'medium' ? '普通' : '低' },
      thing5: { value: createdBy.substring(0, 20) }
    }, `pages/order-sub/order-detail/order-detail?id=${orderId}`)
  }
}

// 发送工单转交通知
async function notifyOrderTransfer(title, toUser, fromUser, orderId) {
  if (WECHAT_CONFIG.templates.order_transfer === '模板ID2') {
    console.log('[微信通知] 模板ID未配置，跳过真实发送')
    return
  }
  const openid = await getUserOpenid(toUser)
  if (!openid || openid.startsWith('wx_')) return
  await sendSubscribeMessage(openid, WECHAT_CONFIG.templates.order_transfer, {
    thing1: { value: title.substring(0, 20) },
    thing2: { value: fromUser.substring(0, 20) },
    thing3: { value: new Date().toLocaleString('zh-CN').substring(0, 20) }
  }, `pages/order-sub/order-detail/order-detail?id=${orderId}`)
}

// 发送工单状态变更通知
async function notifyOrderStatusChange(title, newStatus, targetUser, orderId, changedBy) {
  if (WECHAT_CONFIG.templates.order_status === '模板ID3') {
    console.log('[微信通知] 模板ID未配置，跳过真实发送')
    return
  }
  const openid = await getUserOpenid(targetUser)
  if (!openid || openid.startsWith('wx_')) return

  const statusMap = { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' }
  await sendSubscribeMessage(openid, WECHAT_CONFIG.templates.order_status, {
    thing1: { value: title.substring(0, 20) },
    phrase2: { value: statusMap[newStatus] || newStatus },
    thing3: { value: changedBy.substring(0, 20) },
    time4: { value: new Date().toLocaleString('zh-CN').substring(0, 20) }
  }, `pages/order-sub/order-detail/order-detail?id=${orderId}`)
}

module.exports = {
  WECHAT_CONFIG,
  getAccessToken,
  sendSubscribeMessage,
  notifyOrderCreated,
  notifyOrderTransfer,
  notifyOrderStatusChange
}
