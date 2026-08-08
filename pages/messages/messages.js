// pages/messages/messages.js - 消息通知中心
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    messages: [],
    unreadCount: 0,
    // 筛选
    showFilter: false,
    filter: { startDate: '', endDate: '', orderType: '', orderStatus: '', vendorName: '' },
    filterActive: false,
    // 可选筛选值（从服务端返回）
    filterOptions: { orderTypes: [], orderStatuses: [], vendors: [] },
    // 状态映射（下拉显示用）
    statusMap: { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' },
    typeClassMap: {
      '维修': 'type-repair',
      '安装': 'type-install',
      '保养': 'type-maintain',
      '检测': 'type-inspect',
      '其他': 'type-other'
    }
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadMessages()
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 4 })
    }
  },

  loadMessages() {
    const userName = app.getCurrentUser()
    const params = { recipient: userName }

    // 传入当前筛选条件
    if (this.data.filterActive) {
      const f = this.data.filter
      if (f.startDate) params.startDate = f.startDate
      if (f.endDate) params.endDate = f.endDate
      if (f.orderType) params.orderType = f.orderType
      if (f.orderStatus) params.orderStatus = f.orderStatus
      if (f.vendorName) params.vendorName = f.vendorName
    }

    api.getMessages(params)
      .then(res => {
        const data = res.data || {}
        const typeMap = {
          order_notify: { icon: '📋', bg: '#EFF6FF', tag: 'blue' },
          order_assign: { icon: '📝', bg: '#FEF3C7', tag: 'orange' },
          transfer: { icon: '🔄', bg: '#ECFDF5', tag: 'green' },
          system: { icon: '🔔', bg: '#FEF2F2', tag: 'red' }
        }
        const def = { icon: '💬', bg: '#F3F4F6', tag: 'gray' }
        const formatDate = (isoStr) => {
          if (!isoStr) return ''
          const d = new Date(isoStr)
          const pad = n => String(n).padStart(2, '0')
          return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
        }
        const messages = (data.list || []).map(m => {
          const t = typeMap[m.type] || def
          return { ...m, _icon: t.icon, _bgColor: t.bg, _tagColor: t.tag, _createdAt: formatDate(m.created_at) }
        }).sort((a, b) => {
          if (a.is_read !== b.is_read) return a.is_read ? 1 : -1
          return new Date(b.created_at) - new Date(a.created_at)
        })

        // 更新可选筛选值
        if (data.filters) {
          this.setData({ filterOptions: data.filters })
        }

        this.setData({ messages, unreadCount: data.unreadCount || 0 })
      })
      .catch(err => {
        console.error('[消息] 加载失败:', err)
        wx.showToast({ title: '消息加载失败', icon: 'none' })
      })
  },

  // ===== 筛选 =====
  toggleFilter() {
    this.setData({ showFilter: !this.data.showFilter })
  },

  closeFilter() {
    this.setData({ showFilter: false })
  },

  // 日期选择
  onStartDateChange(e) {
    this.setData({ 'filter.startDate': e.detail.value })
  },

  onEndDateChange(e) {
    this.setData({ 'filter.endDate': e.detail.value })
  },

  // 选择工单类型
  onTypeSelect(e) {
    this.setData({ 'filter.orderType': e.currentTarget.dataset.val || '' })
  },

  // 选择进度
  onStatusSelect(e) {
    this.setData({ 'filter.orderStatus': e.currentTarget.dataset.val || '' })
  },

  // 选择维护商
  onVendorSelect(e) {
    this.setData({ 'filter.vendorName': e.currentTarget.dataset.val || '' })
  },

  // 应用筛选
  applyFilter() {
    const f = this.data.filter
    const active = !!(f.startDate || f.endDate || f.orderType || f.orderStatus || f.vendorName)
    this.setData({ filterActive: active, showFilter: false })
    this.loadMessages()
    if (active) wx.showToast({ title: '筛选已应用', icon: 'success', duration: 1500 })
  },

  // 重置筛选
  resetFilter() {
    this.setData({
      filter: { startDate: '', endDate: '', orderType: '', orderStatus: '', vendorName: '' },
      filterActive: false,
      showFilter: false
    })
    this.loadMessages()
    wx.showToast({ title: '筛选已重置', icon: 'none', duration: 1500 })
  },

  // ===== 消息操作 =====
  goDetail(e) {
    const { id, orderId, isRead } = e.currentTarget.dataset

    if (!isRead) {
      api.markRead(id)
        .then(() => this.loadMessages())
        .catch(() => {})
    }

    if (orderId) {
      wx.navigateTo({ url: `/pages/order-sub/order-detail/order-detail?id=${orderId}` })
    }
  },

  markAllRead() {
    api.markAllRead(app.getCurrentUser())
      .then(() => {
        this.loadMessages()
        wx.showToast({ title: '已全部标为已读', icon: 'success' })
      })
      .catch(() => wx.showToast({ title: '操作失败', icon: 'none' }))
  }
})
