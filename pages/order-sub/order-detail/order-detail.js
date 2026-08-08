// pages/order-detail/order-detail.js - 工单详情（核心中转页）
const app = getApp()
const api = require('../../utils/api')
const subscribe = require('../../utils/subscribe')

Page({
  data: {
    orderId: null,
    order: {},
    records: [],
    statusMap: {
      pending: '待处理', processing: '处理中',
      completed: '已完成', cancelled: '已取消'
    },
    assignedOnline: false,     // 负责人是否在线
    showStatus: false,
    showRecord: false,
    showTransfer: false,
    recordContent: '',
    recordImages: [],          // 本地待上传图片
    submitting: false,
    transferUsers: []
  },

  onLoad(options) {
    if (!app.checkLogin()) return
    this.setData({ orderId: options.id })
  },

  formatDate(isoStr) {
    if (!isoStr) return ''
    const d = new Date(isoStr)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadData()
    this.loadUserStatus()
  },

  // 加载用户列表，匹配负责人在线状态 + 转交候选人
  loadUserStatus() {
    api.getUsers({ pageSize: 200 }).then(res => {
      if (!res || res.code !== 200 || !res.data) return
      const users = (res.data.list || []).filter(u => u.status !== 0)
      // 构建 name → user_status 映射
      const map = {}
      users.forEach(u => { if (u.name) map[u.name] = u.user_status })
      // 匹配负责人状态
      const assignedTo = this.data.order.assigned_to
      const isOnline = assignedTo ? (map[assignedTo] === 'online') : false
      // 转交候选人（排除当前用户和负责人）
      const curUser = app.getCurrentUser()
      const candidates = users.filter(u => u.name !== curUser && u.name !== assignedTo)
      this.setData({
        assignedOnline: isOnline,
        transferUsers: candidates
      })
    }).catch(() => {})
  },

  loadData() {
    api.getOrderDetail(this.data.orderId)
      .then(res => {
        // 服务端返回 code !== 200 时（如 404 工单不存在），res.data 为 undefined
        if (!res || res.code !== 200 || !res.data) {
          const msg = (res && res.msg) || '工单不存在'
          wx.showToast({ title: msg, icon: 'none' })
          setTimeout(() => wx.navigateBack(), 1500)
          return
        }
        const { order, records } = res.data
        // 格式化创建时间
        if (order) order._createdAt = this.formatDate(order.created_at)
        // 解析图片字段：数据库 JSON 字符串 → 数组 → 补全为完整 URL
        const base = api.getDownloadUrl('')
        // 解析工单本身的图片
        if (order) {
          let orderImgs = []
          if (order.images) {
            try { orderImgs = JSON.parse(order.images) } catch (e) { orderImgs = [] }
          }
          order.imageList = orderImgs.map(u => base + u)
        }
        // 解析跟进记录的图片
        const list = (records || []).map(r => {
          let imgs = []
          if (r.images) {
            try { imgs = JSON.parse(r.images) } catch (e) { imgs = [] }
          }
          return { ...r, _createdAt: this.formatDate(r.created_at), imageList: imgs.map(u => base + u) }
        })
        this.setData({ order, records: list }, () => {
          // 数据加载后再刷新一次在线状态
          this.loadUserStatus()
        })
      })
      .catch(() => {
        wx.showToast({ title: '加载失败，请重试', icon: 'none' })
        setTimeout(() => wx.navigateBack(), 1500)
      })
  },

  // === 修改状态 ===
  showStatusModal() { this.setData({ showStatus: true }) },
  hideStatusModal() { this.setData({ showStatus: false }) },

  changeStatus(e) {
    const newStatus = e.currentTarget.dataset.status
    api.updateOrderStatus(this.data.orderId, newStatus, app.getCurrentUser())
      .then(() => {
        this.setData({ showStatus: false }, () => this.loadData())
        wx.showToast({ title: '状态已更新', icon: 'success' })
      })
      .catch(() => wx.showToast({ title: '更新失败', icon: 'none' }))
  },

  // === 跟进记录 ===
  showRecordModal() { this.setData({ showRecord: true, recordContent: '', recordImages: [] }) },
  hideRecordModal() { this.setData({ showRecord: false }) },

  onRecordInput(e) {
    this.setData({ recordContent: e.detail.value })
  },

  // 选择图片（最多 6 张）
  chooseImage() {
    const remain = 6 - this.data.recordImages.length
    if (remain <= 0) return wx.showToast({ title: '最多 6 张图片', icon: 'none' })
    wx.chooseMedia({
      count: remain,
      mediaType: ['image'],
      success: res => {
        const newImages = res.tempFiles.map(f => f.tempFilePath)
        this.setData({ recordImages: [...this.data.recordImages, ...newImages] })
      }
    })
  },

  removeImage(e) {
    const idx = e.currentTarget.dataset.idx
    const list = [...this.data.recordImages]
    list.splice(idx, 1)
    this.setData({ recordImages: list })
  },

  // 预览本地待上传图片
  previewLocal(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.url,
      urls: this.data.recordImages
    })
  },

  // 预览工单图片
  previewOrderImage(e) {
    const urls = this.data.order.imageList
    wx.previewImage({ current: urls[e.currentTarget.dataset.idx], urls })
  },

  // 预览记录中的图片
  previewRecordImage(e) {
    const { recordIdx, imgIdx } = e.currentTarget.dataset
    const urls = this.data.records[recordIdx].imageList
    wx.previewImage({ current: urls[imgIdx], urls })
  },

  submitRecord() {
    if (this.data.submitting) return
    const content = this.data.recordContent.trim()
    const images = this.data.recordImages
    if (!content && images.length === 0) {
      return wx.showToast({ title: '请输入内容或添加图片', icon: 'none' })
    }

    this.setData({ submitting: true })
    wx.showLoading({ title: '提交中...', mask: true })

    // 先上传全部图片，收集服务端返回的相对路径
    const uploadAll = images.length > 0
      ? Promise.all(images.map(p => api.uploadImage(p).then(r => r.data.url)))
      : Promise.resolve([])

    uploadAll
      .then(urls => api.addOrderRecord({
        orderId: this.data.orderId,
        content: content || '（图片记录）',
        createdBy: app.getCurrentUser(),
        images: urls
      }))
      .then(() => {
        wx.hideLoading()
        this.setData({ submitting: false, showRecord: false }, () => this.loadData())
        wx.showToast({ title: '跟进记录已保存', icon: 'success' })
      })
      .catch(err => {
        wx.hideLoading()
        console.error('[跟进记录] 保存失败:', err)
        this.setData({ submitting: false })
        wx.showToast({ title: err.msg || '保存失败', icon: 'none' })
      })
  },

  // === 工单转交 ===
  showTransferModal() {
    // 候选列表已在 loadUserStatus 中加载并过滤
    this.setData({ showTransfer: true })
  },

  hideTransferModal() { this.setData({ showTransfer: false }) },

  confirmTransfer(e) {
    const targetName = e.currentTarget.dataset.name
    wx.showModal({
      title: '确认转交',
      content: `确定将工单转交给「${targetName}」吗？`,
      success: modalRes => {
        if (modalRes.confirm) {
          // 使用专用转交接口
          api.transferOrder({
            orderId: this.data.orderId,
            toUser: targetName,
            fromUser: app.getCurrentUser()
          }).then(() => {
            this.setData({ showTransfer: false }, () => this.loadData())
            wx.showToast({ title: '转交成功', icon: 'success' })
            // 请求订阅消息授权
            subscribe.subscribeOnTransfer()
          }).catch(() => wx.showToast({ title: '转交失败', icon: 'none' }))
        }
      }
    })
  },

  goEdit() {
    wx.navigateTo({ url: `/pages/order-sub/order-form/order-form?id=${this.data.orderId}` })
  },

  goCustomerDetail() {
    if (this.data.order.customer_id) {
      wx.navigateTo({ url: `/pages/customer-sub/customer-detail/customer-detail?id=${this.data.order.customer_id}` })
    }
  },

  noop() {}
})
