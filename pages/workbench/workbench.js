// pages/workbench/workbench.js - 工作台首页
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    userInfo: {},
    userStatus: 'online',
    currentTime: '',
    greeting: '早上好',
    statusMap: {
      pending: '待处理', processing: '处理中',
      completed: '已完成', cancelled: '已取消'
    },
    stats: { pending: 0, processing: 0, completed: 0, total: 0 },
    totalAmount: 0, completedAmount: 0, pendingAmount: 0,
    recentOrders: []
  },

  onShow() {
    if (!app.checkLogin()) return
    this.setData({ userStatus: app.globalData.userStatus || 'online' })
    this.updateTime()
    // 每秒刷新时间
    this._timeTimer = setInterval(() => { this.updateTime() }, 1000)
    this.loadData()
    // 同步 tabBar 选中状态
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 0 })
    }
  },

  onHide() {
    if (this._timeTimer) {
      clearInterval(this._timeTimer)
      this._timeTimer = null
    }
  },

  getGreeting() {
    const h = new Date().getHours()
    if (h >= 5 && h < 12) return '早上好'
    if (h >= 12 && h < 14) return '中午好'
    if (h >= 14 && h < 18) return '下午好'
    return '晚上好'
  },

  updateTime() {
    const now = new Date()
    const weekDays = ['日', '一', '二', '三', '四', '五', '六']
    const pad = n => String(n).padStart(2, '0')
    const s = `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日 ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} 星期${weekDays[now.getDay()]}`
    this.setData({ currentTime: s, greeting: this.getGreeting() })
  },

  loadData() {
    const userInfo = app.globalData.userInfo || {}

    this.setData({ userInfo })

    // 所有用户查看全量工单
    api.getOrders({})
      .then(res => {
        const orders = res.data.list || []
        const stats = {
          pending: orders.filter(o => o.status === 'pending').length,
          processing: orders.filter(o => o.status === 'processing').length,
          completed: orders.filter(o => o.status === 'completed').length,
          total: orders.length
        }
        // 金额汇总
        const totalAmount = orders.reduce((s, o) => s + (parseFloat(o.cost) || 0), 0)
        const completedAmount = orders.filter(o => o.status === 'completed').reduce((s, o) => s + (parseFloat(o.cost) || 0), 0)
        const pendingAmount = orders.filter(o => o.status === 'pending' || o.status === 'processing').reduce((s, o) => s + (parseFloat(o.cost) || 0), 0)

        const recentOrders = [...orders].sort((a, b) => b.id - a.id).slice(0, 5)
        this.setData({ stats, totalAmount, completedAmount, pendingAmount, recentOrders })
      })
      .catch((err) => {
        console.error('工作台加载数据失败:', err)
        wx.showToast({ title: err.msg || '数据加载失败', icon: 'none' })
      })
  },

  goOrderList(e) {
    const status = e.currentTarget.dataset.status || ''
    app.globalData._orderFilter = status
    wx.switchTab({ url: '/pages/order-list/order-list' })
  },

  goNewOrder() {
    wx.navigateTo({ url: '/pages/order-sub/order-form/order-form' })
  },

  goCustomerTab() {
    wx.switchTab({ url: '/pages/customer-list/customer-list' })
  },

  goNewCustomer() {
    wx.navigateTo({ url: '/pages/customer-sub/customer-form/customer-form' })
  },

  goOrderDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/order-sub/order-detail/order-detail?id=${id}` })
  },

  goProfile() {
    wx.navigateTo({ url: '/pages/user-sub/mine/mine' })
  },

  goContacts() {
    wx.navigateTo({ url: '/pages/user-sub/contacts/contacts' })
  },

  goMessages() {
    wx.switchTab({ url: '/pages/messages/messages' })
  },

  goStatistics() {
    wx.switchTab({ url: '/pages/statistics/statistics' })
  },

  goNewFullOrder() {
    wx.navigateTo({ url: '/pages/order-sub/order-form/order-form?type=维修' })
  },

  goNewInstallOrder() {
    wx.navigateTo({ url: '/pages/order-sub/order-form/order-form?type=安装' })
  },

  // 切换用户在线状态（自定义滑动开关 tap 事件）
  onStatusToggle() {
    const currentStatus = this.data.userStatus || app.globalData.userStatus || 'online'
    const newStatus = currentStatus === 'online' ? 'offline' : 'online'
    const openid = app.getOpenid()

    if (!openid) {
      wx.showToast({ title: '登录信息丢失，请重新登录', icon: 'none' })
      return
    }

    // 先更新 UI，再请求后端
    this.setData({ userStatus: newStatus })
    app.setUserStatus(newStatus)

    wx.showLoading({ title: '切换中...' })
    api.updateUserStatus({ openid, user_status: newStatus })
      .then(res => {
        wx.hideLoading()
        if (res && res.code === 200) {
          wx.showToast({ title: res.msg || '状态已更新', icon: 'success', duration: 1200 })
        } else {
          // 失败则回滚
          this.setData({ userStatus: currentStatus })
          app.setUserStatus(currentStatus)
          wx.showToast({ title: (res && res.msg) || '切换失败', icon: 'none' })
        }
      })
      .catch(err => {
        wx.hideLoading()
        // 网络错误回滚状态
        this.setData({ userStatus: currentStatus })
        app.setUserStatus(currentStatus)
        console.error('切换状态失败:', err)
        wx.showToast({ title: (err && err.msg) || '切换失败，请重试', icon: 'none', duration: 2000 })
      })
  },
})
