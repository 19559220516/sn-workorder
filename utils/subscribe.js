// utils/subscribe.js - 微信订阅消息授权
// 调用 wx.requestSubscribeMessage 向用户请求订阅消息授权

// 订阅消息模板ID（需在微信公众平台申请订阅消息模板）
const TEMPLATE_IDS = {
  order_created: '模板ID1',   // 新工单通知
  order_transfer: '模板ID2',  // 工单转交通知
  order_status: '模板ID3'     // 工单状态变更通知
}

// 请求订阅消息授权
// @param {string[]} scenes - 需要订阅的场景: ['order_created', 'order_transfer', 'order_status']
// @returns {Promise<object>} - { accepted: string[], rejected: string[] }
function requestSubscribe(scenes = ['order_created', 'order_transfer', 'order_status']) {
  const tmplIds = scenes
    .map(s => TEMPLATE_IDS[s])
    .filter(id => id && !id.startsWith('模板ID')) // 过滤未配置的模板

  if (tmplIds.length === 0) {
    console.log('[订阅消息] 没有配置模板ID，跳过授权请求')
    return Promise.resolve({ accepted: [], rejected: [], skipped: true })
  }

  return new Promise((resolve) => {
    wx.requestSubscribeMessage({
      tmplIds,
      success(res) {
        const accepted = []
        const rejected = []
        for (const [id, status] of Object.entries(res)) {
          // 兼容不同的返回格式
          const acceptStatus = typeof status === 'object' ? status.errMsg : status
          if (acceptStatus === 'accept') {
            accepted.push(id)
          } else {
            rejected.push(id)
          }
        }
        console.log('[订阅消息] 授权结果:', { accepted, rejected })
        resolve({ accepted, rejected })
      },
      fail(err) {
        console.log('[订阅消息] 用户取消或失败:', err.errMsg)
        resolve({ accepted: [], rejected: tmplIds, cancelled: true })
      }
    })
  })
}

// 创建工单后请求订阅
function subscribeOnOrderCreate() {
  return requestSubscribe(['order_created', 'order_status'])
}

// 转交工单时请求订阅
function subscribeOnTransfer() {
  return requestSubscribe(['order_transfer', 'order_status'])
}

module.exports = {
  TEMPLATE_IDS,
  requestSubscribe,
  subscribeOnOrderCreate,
  subscribeOnTransfer
}
