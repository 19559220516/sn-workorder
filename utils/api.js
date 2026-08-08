// utils/api.js - SN售后工单系统 API 封装（MySQL后端版）

// ========== 基础请求 ==========

function request(path, method = 'GET', data = {}, options = {}) {
  return new Promise((resolve, reject) => {
    const app = getApp()
    const baseUrl = (app && app.globalData) ? app.globalData.apiBaseUrl : 'http://localhost:3000'
    wx.request({
      url: baseUrl + path,
      method,
      data,
      header: { 'content-type': 'application/json', 'ngrok-skip-browser-warning': '1' },
      timeout: options.timeout || 15000,
      success: (res) => {
        if (res.statusCode === 200) {
          resolve(res.data)
        } else {
          const errData = res.data || {}
          reject({ code: errData.code || res.statusCode, msg: errData.msg || '服务器错误(' + res.statusCode + ')' })
        }
      },
      fail: (err) => {
        console.error('wx.request fail:', err)
        // 网络层错误：超时、域名校验失败、无法连接等
        let msg = '网络连接失败'
        if (err.errMsg) {
          if (err.errMsg.includes('timeout')) {
            msg = '请求超时，请检查网络'
          } else if (err.errMsg.includes('url not in domain list')) {
            msg = '请开启"不校验合法域名"选项'
          } else if (err.errMsg.includes('fail')) {
            msg = '服务器连接失败，请确认后端已启动'
          }
        }
        reject({ code: -1, msg: msg })
      }
    })
  })
}

// ========== 公共状态映射 ==========
const STATUS_MAP = { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' }
const PRIORITY_MAP = { low: '低', medium: '中', high: '高', urgent: '紧急' }

function mapEnum(obj, map) {
  Object.keys(map).forEach(k => {
    obj[k + '_text'] = map[obj[k]] || obj[k]
  })
}

function mapEnumList(list, map) {
  list.forEach(item => mapEnum(item, map))
}

// ========== 认证接口 ==========

function login(code, devOpenid) {
  return request('/api/auth/login', 'POST', { code, dev_openid: devOpenid || '' })
}

function updateProfile(data) {
  return request('/api/auth/update-profile', 'POST', data)
}

function updateUserStatus(data) {
  return request('/api/auth/update-status', 'POST', data)
}

// ========== 用户接口 ==========

function getUsers(params = {}) {
  return request('/api/users/list', 'GET', params).then(res => {
    if (res.data && res.data.list) {
      mapEnumList(res.data.list, STATUS_MAP)
    }
    return res
  })
}

function createUser(data) {
  return request('/api/users/create', 'POST', data)
}

function updateUser(id, data) {
  return request('/api/users/update/' + id, 'PUT', data)
}

function deleteUser(id) {
  return request('/api/users/delete/' + id, 'DELETE')
}

function getUserDetail(id) {
  return request('/api/users/detail/' + id, 'GET')
}

// ========== 客户接口 ==========

function getCustomers(params = {}) {
  return request('/api/customers/list', 'GET', params)
}

function getCustomerDetail(id) {
  return request('/api/customers/detail/' + id, 'GET')
}

function createCustomer(data) {
  return request('/api/customers/create', 'POST', data)
}

function updateCustomer(id, data) {
  return request('/api/customers/update/' + id, 'PUT', data)
}

function deleteCustomer(id) {
  return request('/api/customers/delete/' + id, 'DELETE')
}

// ========== 工单接口 ==========

function getOrders(params = {}) {
  return request('/api/orders/list', 'GET', params).then(res => {
    if (res.data && res.data.list) {
      mapEnumList(res.data.list, STATUS_MAP)
      mapEnumList(res.data.list, PRIORITY_MAP)
    }
    return res
  })
}

function getOrderDetail(id) {
  return request('/api/orders/detail/' + id, 'GET')
}

function createOrder(data) {
  return request('/api/orders/create', 'POST', data)
}

function updateOrder(id, data) {
  return request('/api/orders/update/' + id, 'PUT', data)
}

function deleteOrder(id) {
  return request('/api/orders/delete/' + id, 'DELETE')
}

function updateOrderStatus(id, status, operator) {
  return request('/api/orders/status/' + id, 'PUT', { status, operator: operator || '' })
}

// ========== 维护商接口 ==========

function getVendors(params = {}) {
  return request('/api/vendors/list', 'GET', params)
}

function createVendor(data) {
  return request('/api/vendors/create', 'POST', data)
}

function updateVendor(id, data) {
  return request('/api/vendors/update/' + id, 'PUT', data)
}

function deleteVendor(id) {
  return request('/api/vendors/delete/' + id, 'DELETE')
}

// ========== 消息接口 ==========

function getMessages(params = {}) {
  return request('/api/messages/list', 'GET', params)
}

function markRead(id) {
  return request('/api/messages/read/' + id, 'PUT')
}

function markAllRead(recipient) {
  return request('/api/messages/read-all', 'PUT', { recipient })
}

// ========== 统计接口 ==========

function getStatistics(params = {}) {
  return request('/api/statistics/dashboard', 'GET', params)
}

function getStatisticsTrend(params = {}) {
  return request('/api/statistics/trend', 'GET', params)
}

// ========== 文件上传 ==========

function uploadImage(filePath) {
  return new Promise((resolve, reject) => {
    const app = getApp()
    const baseUrl = (app && app.globalData) ? app.globalData.apiBaseUrl : 'http://localhost:3000'
    const url = baseUrl + '/api/upload/image'

    console.log('[uploadImage] 上传地址:', url)
    console.log('[uploadImage] 文件路径:', filePath)

    // 手动超时兜底（wx.uploadFile 无原生 timeout 属性）
    let timedOut = false
    const timer = setTimeout(() => {
      timedOut = true
      reject({ code: -1, msg: '上传超时，请确认手机与服务器在同一网络' })
    }, 20000)

    wx.uploadFile({
      url,
      filePath,
      name: 'file',
      header: {
        'content-type': 'multipart/form-data',
        'ngrok-skip-browser-warning': '1'
      },
      success(res) {
        if (timedOut) return
        clearTimeout(timer)
        console.log('[uploadImage] statusCode:', res.statusCode)
        console.log('[uploadImage] data:', res.data)
        if (res.statusCode !== 200) {
          reject({ code: res.statusCode, msg: '服务器错误(' + res.statusCode + ')，请稍后重试' })
          return
        }
        try {
          const result = JSON.parse(res.data)
          if (result && result.code === 200) {
            resolve(result)
          } else {
            reject({ code: result.code || -1, msg: result.msg || '上传失败' })
          }
        } catch (e) {
          console.error('[uploadImage] JSON解析失败, data:', res.data)
          reject({ code: -1, msg: '服务器响应异常，请稍后重试' })
        }
      },
      fail(err) {
        if (timedOut) return
        clearTimeout(timer)
        console.error('[uploadImage] fail:', JSON.stringify(err))
        let msg = '上传失败'
        if (err.errMsg) {
          if (err.errMsg.includes('timeout')) {
            msg = '上传超时，请检查网络'
          } else if (err.errMsg.includes('fail') || err.errMsg.includes('error')) {
            msg = '服务器连接失败\n请确认手机与电脑在同一WiFi\n电脑IP: ' + baseUrl
          } else {
            msg = err.errMsg
          }
        }
        reject({ code: -1, msg })
      }
    })
  })
}

function getDownloadUrl(relativePath) {
  const app = getApp()
  const baseUrl = (app && app.globalData) ? app.globalData.apiBaseUrl : 'http://localhost:3000'
  return baseUrl + relativePath
}

// ========== 工单扩展接口 ==========

function addOrderRecord(data) {
  return request('/api/orders/record/add', 'POST', data)
}

function transferOrder(data) {
  return request('/api/orders/transfer', 'POST', data)
}

// ========== 导出接口 ==========

function exportOrders(params) {
  return request('/api/export/orders', 'POST', params)
}

function exportStatistics(params) {
  return request('/api/export/statistics', 'POST', params)
}

// Base64 上传（绕过 wx.uploadFile 2MB 限制）
function uploadImageBase64(filePath) {
  return new Promise((resolve, reject) => {
    const fs = wx.getFileSystemManager()
    fs.readFile({
      filePath,
      encoding: 'base64',
      success: (readRes) => {
        const app = getApp()
        const baseUrl = (app && app.globalData) ? app.globalData.apiBaseUrl : 'http://localhost:3000'
        const url = baseUrl + '/api/upload/base64'
        console.log('[base64上传] 发送中, 数据长度:', readRes.data.length)
        wx.request({
          url,
          method: 'POST',
          data: { image: readRes.data },
          header: { 'content-type': 'application/json', 'ngrok-skip-browser-warning': '1' },
          timeout: 30000,
          success: (wxRes) => {
            if (wxRes.statusCode === 200 && wxRes.data && wxRes.data.code === 200) {
              resolve(wxRes.data)
            } else {
              reject({ code: -1, msg: (wxRes.data && wxRes.data.msg) || '上传失败' })
            }
          },
          fail: (err) => {
            console.error('[base64上传] 请求失败:', JSON.stringify(err))
            reject({ code: -1, msg: err.errMsg || '上传失败' })
          }
        })
      },
      fail: (err) => {
        console.error('[base64上传] 读文件失败:', JSON.stringify(err))
        reject({ code: -1, msg: '读取图片失败' })
      }
    })
  })
}

// 导出
module.exports = {
  // 认证
  login,
  updateProfile,
  updateUserStatus,
  // 用户
  getUsers,
  getUserDetail,
  createUser,
  updateUser,
  deleteUser,
  // 客户
  getCustomers,
  getCustomerDetail,
  createCustomer,
  updateCustomer,
  deleteCustomer,
  // 工单
  getOrders,
  getOrderDetail,
  createOrder,
  updateOrder,
  updateOrderStatus,
  deleteOrder,
  // 维护商
  getVendors,
  createVendor,
  updateVendor,
  deleteVendor,
  // 消息
  getMessages,
  markRead,
  markAllRead,
  // 统计
  getStatistics,
  getStatisticsTrend,
  // 文件
  uploadImage,
  uploadImageBase64,
  getDownloadUrl,
  // 工单扩展
  addOrderRecord,
  transferOrder,
  // 导出
  exportOrders,
  exportStatistics
}
