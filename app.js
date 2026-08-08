// app.js - SN售后工单小程序（MySQL后端版）
const api = require('./utils/api')

// 持久化 openid 的 key（退出登录时不清除，保证下次登录复用同一账号）
const PERSIST_OPENID_KEY = '_dev_openid_persist'

App({
  globalData: {
    userInfo: null,
    isLogin: false,
    userStatus: 'offline',  // 用户在线状态：online=在线 offline=离线
    // ★ 真机调试：改为你电脑的局域网 IP，例如 'http://192.168.1.100:3000'
    // 模拟器：保持 'http://localhost:3000'
    apiBaseUrl: 'http://192.168.1.10:3000'
  },

  onLaunch() {
    const loginInfo = wx.getStorageSync('loginInfo')
    if (loginInfo && loginInfo.userInfo && loginInfo.userInfo.openid) {
      this.globalData.userInfo = loginInfo.userInfo
      this.globalData.isLogin = true
      this.globalData.userStatus = loginInfo.userStatus || 'offline'
    }
  },

  onShow() {
    // 小程序切换到前台：已登录用户自动设为在线
    if (this.globalData.isLogin && this.globalData.userInfo && this.globalData.userInfo.openid) {
      this.reportStatus('online')
    }
  },

  onHide() {
    // 小程序切换到后台：已登录用户自动设为离线
    if (this.globalData.isLogin && this.globalData.userInfo && this.globalData.userInfo.openid) {
      this.reportStatus('offline')
    }
  },

  // 上报在线/离线状态（带防抖，避免频繁请求）
  reportStatus(status) {
    const openid = this.globalData.userInfo ? this.globalData.userInfo.openid : ''
    if (!openid) return
    // 清除之前的定时器
    if (this._statusTimer) { clearTimeout(this._statusTimer); this._statusTimer = null }
    this._statusTimer = setTimeout(() => {
      api.updateUserStatus({ openid, user_status: status })
        .then(() => { this.globalData.userStatus = status })
        .catch(e => console.log('状态上报失败:', e.message || e))
    }, 500)
  },

  // 检查是否已登录（供登录页使用）
  isAlreadyLogin() {
    // 优先用内存中的状态
    if (this.globalData.isLogin && this.globalData.userInfo && this.globalData.userInfo.openid) {
      return true
    }
    // 尝试从 storage 恢复（内存被清但 storage 还在的情况）
    const loginInfo = wx.getStorageSync('loginInfo')
    if (loginInfo && loginInfo.userInfo && loginInfo.userInfo.openid) {
      this.globalData.userInfo = loginInfo.userInfo
      this.globalData.isLogin = true
      this.globalData.userStatus = loginInfo.userStatus || 'offline'
      return true
    }
    // 兜底：有持久化 openid 说明以前登录过，但 loginInfo 丢了（如退出登录后）
    // 这种情况返回 false 让用户重新走授权，但会把旧 openid 传给后端复用
    return false
  },

  // 登录 — 始终携带已持久化的 openid，确保后端复用同一用户
  login(code) {
    // 1. 先从 loginInfo 中取（正常使用中）
    // 2. 再从持久化 key 中取（退出登录后重新授权）
    const loginInfo = wx.getStorageSync('loginInfo')
    let devOpenid = (loginInfo && loginInfo.userInfo && loginInfo.userInfo.openid) ? loginInfo.userInfo.openid : ''
    if (!devOpenid) {
      devOpenid = wx.getStorageSync(PERSIST_OPENID_KEY) || ''
    }
    return api.login(code, devOpenid)
  },

  // 设置登录信息
  setLoginInfo(userInfo, userStatus) {
    this.globalData.userInfo = userInfo
    this.globalData.isLogin = true
    this.globalData.userStatus = userStatus || userInfo.user_status || 'offline'
    wx.setStorageSync('loginInfo', { userInfo, userStatus: this.globalData.userStatus })
    // 持久化 openid：退出登录时不删除，下次登录可复用
    if (userInfo && userInfo.openid) {
      wx.setStorageSync(PERSIST_OPENID_KEY, userInfo.openid)
    }
  },

  // 更新用户状态
  setUserStatus(status) {
    this.globalData.userStatus = status
    const loginInfo = wx.getStorageSync('loginInfo') || {}
    loginInfo.userStatus = status
    wx.setStorageSync('loginInfo', loginInfo)
  },

  // 退出登录 — 只清 loginInfo，保留 _dev_openid_persist
  logout() {
    // 先上报离线
    const openid = this.globalData.userInfo ? this.globalData.userInfo.openid : ''
    if (openid) {
      api.updateUserStatus({ openid, user_status: 'offline' }).catch(() => {})
    }
    this.globalData.userInfo = null
    this.globalData.isLogin = false
    this.globalData.userStatus = 'offline'
    wx.removeStorageSync('loginInfo')
    // 注意：不清除 PERSIST_OPENID_KEY，下次登录复用同一账号
  },

  // 检查登录
  checkLogin() {
    if (!this.globalData.isLogin) {
      wx.reLaunch({ url: '/pages/login/login' })
      return false
    }
    return true
  },

  // 获取当前操作人名称
  getCurrentUser() {
    return this.globalData.userInfo ? this.globalData.userInfo.name : ''
  },

  // 获取当前openid
  getOpenid() {
    return this.globalData.userInfo ? this.globalData.userInfo.openid : ''
  }
})
