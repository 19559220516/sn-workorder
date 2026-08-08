// pages/customer-list/customer-list.js - 客户列表
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    searchKey: '',
    showFilter: false,
    filterCreator: '',
    allCustomers: [],
    filteredList: [],
    creators: []
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadData()
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 1 })
    }
  },

  loadData() {
    // 所有用户查看全量客户
    api.getCustomers({})
      .then(res => {
        const customers = res.data.list || []
        const creators = [...new Set(customers.map(c => c.created_by))]
        this.setData({ allCustomers: customers, creators }, () => this.applyFilter())
      })
      .catch(() => {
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
    if (key === 'creator') {
      this.setData({ filterCreator: value }, () => this.applyFilter())
    }
  },

  applyFilter() {
    let list = [...this.data.allCustomers]
    const { searchKey, filterCreator } = this.data

    if (searchKey) {
      const kw = searchKey.toLowerCase()
      list = list.filter(c =>
        (c.name && c.name.toLowerCase().includes(kw)) ||
        (c.contact_name && c.contact_name.toLowerCase().includes(kw)) ||
        (c.phone && c.phone.includes(kw)) ||
        (c.billing_id && c.billing_id.toLowerCase().includes(kw)) ||
        (c.audit_id && c.audit_id.toLowerCase().includes(kw)) ||
        (c.address && c.address.toLowerCase().includes(kw)) ||
        (c.company && c.company.toLowerCase().includes(kw)) ||
        (c.vendor_name && c.vendor_name.toLowerCase().includes(kw))
      )
    }

    if (filterCreator && filterCreator !== '') {
      list = list.filter(c => c.created_by === filterCreator)
    }

    this.setData({ filteredList: list })
  },

  goDetail(e) {
    const id = e.currentTarget.dataset.id
    wx.navigateTo({ url: `/pages/customer-sub/customer-detail/customer-detail?id=${id}` })
  },

  goNewCustomer() {
    wx.navigateTo({ url: '/pages/customer-sub/customer-form/customer-form' })
  }
})
