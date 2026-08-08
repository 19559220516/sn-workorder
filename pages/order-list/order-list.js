// pages/order-list/order-list.js - 工单列表
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    searchKey: '',
    showFilter: false,
    filterStatus: '',
    filterPriority: '',
    filterType: '',
    allOrders: [],
    filteredList: [],
    statusMap: { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消', transferred: '已转交' },
    statusOptions: ['全部状态', '待处理', '处理中', '已完成', '已取消'],
    statusValues: ['', 'pending', 'processing', 'completed', 'cancelled'],
    statusIndex: 0,
    typeOptions: ['全部类型', '维修', '安装', '保养', '检测', '其他'],
    typeValues: ['', '维修', '安装', '保养', '检测', '其他'],
    typeIndex: 0,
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
    this.loadData()
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 2 })
    }
  },

  formatDate(isoStr) {
    if (!isoStr) return ''
    const d = new Date(isoStr)
    const pad = n => String(n).padStart(2, '0')
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
  },

  loadData() {
    // 读取从工作台传递的筛选状态
    const statusFilter = app.globalData._orderFilter
    if (statusFilter) {
      this.setData({ filterStatus: statusFilter })
      app.globalData._orderFilter = null
    }

    // 所有用户查看全量工单
    api.getOrders({})
      .then(res => {
        const orders = res.data.list || []
        orders.forEach(o => { o._createdAt = this.formatDate(o.created_at) })
        console.log('[工单] 加载到', orders.length, '条工单')
        this.setData({ allOrders: orders }, () => this.applyFilter())
      })
      .catch(err => {
        console.error('[工单] 加载失败:', err)
        wx.showToast({ title: '加载失败', icon: 'none' })
      })
  },

  onSearchInput(e) {
    this.setData({ searchKey: e.detail.value }, () => this.applyFilter())
  },

  onClearSearch() {
    this.setData({ searchKey: '' }, () => this.applyFilter())
  },

  toggleFilter() {
    this.setData({ showFilter: !this.data.showFilter })
  },

  setFilter(e) {
    const { key, value } = e.currentTarget.dataset
    // 优先级筛选仍使用标签方式，再次点击取消选择
    if (key === 'priority') {
      const val = this.data.filterPriority === value ? '' : value
      this.setData({ filterPriority: val }, () => this.applyFilter())
    }
  },

  onStatusChange(e) {
    const idx = parseInt(e.detail.value)
    this.setData({
      statusIndex: idx,
      filterStatus: this.data.statusValues[idx]
    }, () => this.applyFilter())
  },

  onTypeChange(e) {
    const idx = parseInt(e.detail.value)
    this.setData({
      typeIndex: idx,
      filterType: this.data.typeValues[idx]
    }, () => this.applyFilter())
  },

  applyFilter() {
    let list = [...this.data.allOrders]
    const { searchKey, filterStatus, filterPriority, filterType } = this.data

    if (searchKey) {
      const kw = searchKey.toLowerCase()
      list = list.filter(o => o.title && o.title.toLowerCase().includes(kw))
    }
    if (filterStatus) list = list.filter(o => o.status === filterStatus)
    if (filterPriority) list = list.filter(o => o.priority === filterPriority)
    if (filterType) list = list.filter(o => o.type === filterType)

    list.sort((a, b) => b.id - a.id)
    this.setData({ filteredList: list })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/order-sub/order-detail/order-detail?id=${id}` })
  },

  goNewOrder() {
    wx.navigateTo({ url: '/pages/order-sub/order-form/order-form' })
  },

  doExport() {
    wx.showLoading({ title: '生成中...' })
    const { searchKey, filterStatus, filterPriority } = this.data
    const params = {}
    if (filterStatus) params.status = filterStatus
    if (filterPriority) params.priority = filterPriority
    if (searchKey) params.keyword = searchKey

    api.exportOrders(params)
      .then(res => {
        wx.hideLoading()
        const downloadUrl = api.getDownloadUrl(res.data.url)
        console.log('[导出] 下载地址:', downloadUrl)
        wx.downloadFile({
          url: downloadUrl,
          success(result) {
            if (result.statusCode === 200) {
              wx.openDocument({
                filePath: result.tempFilePath,
                fileType: 'xlsx',
                success() { wx.showToast({ title: '导出成功', icon: 'success' }) },
                fail() { wx.showToast({ title: '打开失败，请检查文件', icon: 'none' }) }
              })
            }
          },
          fail(err) {
            console.error('[导出] 下载失败:', err)
            wx.showToast({ title: '下载失败', icon: 'none' })
          }
        })
      })
      .catch(err => {
        wx.hideLoading()
        console.error('[导出] 请求失败:', err)
        wx.showToast({ title: err.msg || '导出失败', icon: 'none' })
      })
  }
})
