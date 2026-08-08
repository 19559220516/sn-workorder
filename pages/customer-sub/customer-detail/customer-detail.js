// pages/customer-detail/customer-detail.js - 客户详情
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    customerId: null,
    customer: {},
    orders: [],
    creatorOnline: false,
    statusMap: { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' }
  },

  onLoad(options) {
    if (!app.checkLogin()) return
    this.setData({ customerId: options.id })
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadData()
  },

  loadData() {
    api.getCustomerDetail(this.data.customerId)
      .then(res => {
        if (!res || res.code !== 200 || !res.data) {
          const msg = (res && res.msg) || '客户不存在'
          wx.showToast({ title: msg, icon: 'none' })
          setTimeout(() => wx.navigateBack(), 1500)
          return
        }
        const { customer, orders: historyOrders } = res.data
        this.setData({ customer, orders: historyOrders || [] }, () => {
          this.loadCreatorStatus()
        })
      })
      .catch(() => {
        wx.showToast({ title: '加载失败，请重试', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 1500)
      })
  },

  // 加载用户列表，匹配创建人是否在线
  loadCreatorStatus() {
    const creator = this.data.customer.created_by
    if (!creator) return
    api.getUsers({ pageSize: 200 }).then(res => {
      if (!res || res.code !== 200 || !res.data) return
      const users = (res.data.list || []).filter(u => u.status !== 0)
      const found = users.find(u => u.name === creator)
      this.setData({ creatorOnline: found && found.user_status === 'online' })
    }).catch(() => {})
  },

  goEdit() {
    wx.navigateTo({ url: `/pages/customer-sub/customer-form/customer-form?id=${this.data.customerId}` })
  },

  goNewOrder() {
    const name = this.data.customer && this.data.customer.name ? encodeURIComponent(this.data.customer.name) : ''
    wx.navigateTo({ url: `/pages/order-sub/order-form/order-form?customerName=${name}` })
  },

  goOrderDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/order-sub/order-detail/order-detail?id=${id}` })
  },

  goOrderList() {
    wx.navigateTo({ url: `/pages/order-list/order-list?customerId=${this.data.customerId}` })
  }
})
