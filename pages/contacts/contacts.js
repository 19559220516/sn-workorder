// pages/contacts/contacts.js - 通讯录（小米风格）
const api = require('../../utils/api')
const app = getApp()
const { groupByLetter } = require('../../utils/pinyin')

const ALPHABET = ['A','B','C','D','E','F','G','H','I','J','K','L','M','N','O','P','Q','R','S','T','U','V','W','X','Y','Z','#']

Page({
  data: {
    keyword: '',
    allUsers: [],         // 原始完整列表
    filteredUsers: [],    // 搜索过滤后的列表
    groupList: [],        // 字母分组 [{letter, list:[]}]
    alphabet: ALPHABET,
    loading: false,
    currentLetter: '',    // 当前触摸的字母（显示提示）
    showLetterTip: false
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadUsers()
    this._pollTimer = setInterval(() => {
      this.refreshSilently()
    }, 20000)
  },

  onHide() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer)
      this._pollTimer = null
    }
  },

  onUnload() {
    if (this._pollTimer) {
      clearInterval(this._pollTimer)
      this._pollTimer = null
    }
  },

  loadUsers() {
    this.setData({ loading: true })
    api.getUsers({ pageSize: 200 })
      .then(res => {
        if (!res || res.code !== 200 || !res.data) {
          wx.showToast({ title: '加载通讯录失败', icon: 'none' })
          return
        }
        let list = res.data.list || []
        list = list.filter(u => u.status !== 0)
        // 按名字排序
        list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh-CN'))
        this.setData({ allUsers: list, filteredUsers: list })
        this.doGroup(list)
      })
      .catch(err => {
        console.error('加载通讯录失败:', err)
        wx.showToast({ title: '加载失败，请重试', icon: 'none' })
      })
      .finally(() => this.setData({ loading: false }))
  },

  refreshSilently() {
    api.getUsers({ pageSize: 200 })
      .then(res => {
        if (!res || res.code !== 200 || !res.data) return
        let list = (res.data.list || []).filter(u => u.status !== 0)
        list.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'zh-CN'))
        this.setData({ allUsers: list })
        this.doGroup(this.data.filteredUsers.length < list.length ? this.data.filteredUsers : list)
      })
      .catch(() => {})
  },

  doGroup(list) {
    const groups = groupByLetter(list)
    this.setData({ groupList: groups })
  },

  onSearch(e) {
    const keyword = e.detail.value.trim()
    this.setData({ keyword })
    if (!keyword) {
      this.setData({ filteredUsers: this.data.allUsers })
      this.doGroup(this.data.allUsers)
      return
    }
    const kw = keyword.toLowerCase()
    const filtered = this.data.allUsers.filter(u =>
      (u.name && u.name.toLowerCase().includes(kw)) ||
      (u.phone && u.phone.includes(keyword))
    )
    this.setData({ filteredUsers: filtered })
    this.doGroup(filtered)
  },

  onClear() {
    this.setData({ keyword: '' })
    this.setData({ filteredUsers: this.data.allUsers })
    this.doGroup(this.data.allUsers)
  },

  // 字母索引触摸开始
  onAlphabetTouch(e) {
    const letter = e.target.dataset.letter
    if (!letter) return
    this.setData({ currentLetter: letter, showLetterTip: true })
    this.scrollToLetter(letter)
  },

  onAlphabetMove(e) {
    const query = wx.createSelectorQuery().in(this)
    query.select('.alphabet-bar').boundingClientRect()
    query.selectViewport().scrollOffset()
    query.exec((res) => {
      const barRect = res[0]
      if (!barRect) return
      const touchY = e.touches[0].clientY
      const index = Math.floor((touchY - barRect.top) / (barRect.height / ALPHABET.length))
      if (index >= 0 && index < ALPHABET.length) {
        const letter = ALPHABET[index]
        this.setData({ currentLetter: letter, showLetterTip: true })
        this.scrollToLetter(letter)
      }
    })
  },

  onAlphabetEnd() {
    setTimeout(() => {
      this.setData({ showLetterTip: false, currentLetter: '' })
    }, 500)
  },

  scrollToLetter(letter) {
    const query = wx.createSelectorQuery().in(this)
    query.select('#group-' + letter).boundingClientRect()
    query.selectViewport().scrollOffset()
    query.exec((res) => {
      const rect = res[0]
      const scroll = res[1]
      if (rect) {
        wx.pageScrollTo({
          scrollTop: scroll.scrollTop + rect.top - 120,
          duration: 200
        })
      }
    })
  },

  // 打电话
  makeCall(e) {
    const phone = e.currentTarget.dataset.phone
    if (!phone) {
      wx.showToast({ title: '未填写电话', icon: 'none' })
      return
    }
    wx.makePhoneCall({ phoneNumber: phone })
  },

  // 加号按钮 - 添加用户（跳转或提示）
  onAddUser() {
    wx.showModal({
      title: '添加用户',
      content: '新用户请通过 PC 管理后台添加，或联系管理员开通账号。',
      showCancel: false,
      confirmText: '知道了'
    })
  }
})
