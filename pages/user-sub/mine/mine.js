// pages/mine/mine.js - 我的
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    userInfo: {},
    displayAvatar: '',
    stats: { pending: 0, processing: 0, completed: 0, total: 0 },
    cacheSize: '0KB',
    version: '1.0.0',
    showEditModal: false,
    editForm: { name: '', phone: '', avatar: '' },
    editFormAvatarUrl: '',
    avatarUploading: false
  },

  onShow() {
    if (!app.checkLogin()) return
    this.loadData()
  },

  onAvatarError(e) {
    // 图片加载失败回退显示文字首字母
    console.log('[头像] 加载失败，URL:', this.data.displayAvatar, '错误:', e.detail)
    this.setData({ displayAvatar: '' })
  },

  onAvatarLoad() {
    console.log('[头像] 加载成功')
  },

  onEditAvatarError() {
    // 编辑弹窗头像加载失败，尝试用远程URL兜底
    const avatar = this.data.editForm.avatar
    if (avatar) {
      const fullUrl = this.fixAvatarUrl(avatar)
      if (fullUrl !== this.data.editFormAvatarUrl) {
        this.setData({ editFormAvatarUrl: fullUrl })
      }
    }
  },

  loadData() {
    const oldUserInfo = app.globalData.userInfo
    const userId = oldUserInfo && oldUserInfo.id
    const userName = oldUserInfo && oldUserInfo.name

    // 从后端获取最新用户数据（确保头像等字段是最新的）
    const refreshUser = userId
      ? api.getUserDetail(userId).then(res => {
          if (res && res.code === 200 && res.data && res.data.user) {
            const fresh = res.data.user
            const userInfo = {
              id: fresh.id, openid: fresh.openid, name: fresh.name,
              phone: fresh.phone, avatar: fresh.avatar || '',
              user_status: fresh.user_status || 'online'
            }
            app.globalData.userInfo = userInfo
            // 同步到本地存储
            wx.setStorageSync('loginInfo', { userInfo, userStatus: userInfo.user_status })
            return userInfo
          }
          return null
        }).catch(() => null)
      : Promise.resolve(null)

    // 加载工单统计 —— 服务端 AND 逻辑，需拆为两次请求然后合并去重
    const ordersByCreated = api.getOrders({ createdBy: userName })
      .then(res => (res.data && res.data.list) || []).catch(() => [])
    const ordersByAssigned = api.getOrders({ assignedTo: userName })
      .then(res => (res.data && res.data.list) || []).catch(() => [])

    Promise.all([refreshUser, ordersByCreated, ordersByAssigned])
      .then(([freshUser, orders1, orders2]) => {
        const userInfo = freshUser || oldUserInfo
        const seen = {}, allOrders = []
        ;[...orders1, ...orders2].forEach(o => { if (!seen[o.id]) { seen[o.id] = true; allOrders.push(o) } })

        const avatarUrl = this.fixAvatarUrl(userInfo.avatar || userInfo.avatar_url || '')
        this.setData({
          userInfo,
          stats: {
            pending: allOrders.filter(o => o.status === 'pending').length,
            processing: allOrders.filter(o => o.status === 'processing').length,
            completed: allOrders.filter(o => o.status === 'completed').length,
            total: allOrders.length
          }
        })
        // 下载头像到本地再显示
        if (avatarUrl) {
          wx.downloadFile({
            url: avatarUrl,
            success: (res) => {
              if (res.statusCode === 200) this.setData({ displayAvatar: res.tempFilePath })
              else this.setData({ displayAvatar: avatarUrl })
            },
            fail: () => this.setData({ displayAvatar: avatarUrl })
          })
        }
      })
      .catch(() => {
        const userInfo = oldUserInfo
        this.setData({ userInfo })
      })

    this.calcCacheSize()
  },

  calcCacheSize() {
    try {
      const size = wx.getStorageInfoSync().currentSize
      this.setData({
        cacheSize: size < 1024 ? size + 'KB' : (size / 1024).toFixed(1) + 'MB'
      })
    } catch (e) {
      this.setData({ cacheSize: '--' })
    }
  },

  goStatistics() {
    wx.navigateTo({ url: '/pages/statistics/statistics' })
  },

  goContacts() {
    wx.navigateTo({ url: '/pages/user-sub/contacts/contacts' })
  },

  goOrderList(e) {
    const status = e.currentTarget.dataset.status || ''
    app.globalData._orderFilter = status
    wx.switchTab({ url: '/pages/order-list/order-list' })
  },

  clearCache() {
    wx.showModal({
      title: '清除缓存',
      content: '将清除本地缓存数据（不影响服务器数据），确定继续？',
      success: (res) => {
        if (res.confirm) {
          wx.clearStorageSync()
          this.calcCacheSize()
          wx.showToast({ title: '缓存已清除', icon: 'success' })
        }
      }
    })
  },

  showAbout() {
    wx.showModal({
      title: '关于系统',
      content: 'SN售后工单管理系统 v1.0.0\n\n用于管理售后工单、客户信息及跟进记录。',
      showCancel: false,
      confirmText: '知道了'
    })
  },

  showEditProfile() {
    const ui = this.data.userInfo
    const avatar = ui.avatar || ''
    this.setData({
      showEditModal: true,
      editForm: { name: ui.name || '', phone: ui.phone || '', avatar: avatar },
      editFormAvatarUrl: ''
    })
    // 已有头像则下载到本地再预览，避免 <image> 加载远程 IP 失败
    if (avatar) {
      const fullUrl = this.fixAvatarUrl(avatar)
      wx.downloadFile({
        url: fullUrl,
        success: (res) => {
          if (res.statusCode === 200) {
            this.setData({ editFormAvatarUrl: res.tempFilePath })
          } else {
            this.setData({ editFormAvatarUrl: fullUrl })
          }
        },
        fail: () => {
          this.setData({ editFormAvatarUrl: fullUrl })
        }
      })
    }
  },

  hideEditModal() {
    this.setData({ showEditModal: false })
  },

  onEditName(e) {
    this.setData({ 'editForm.name': e.detail.value })
  },

  onEditPhone(e) {
    this.setData({ 'editForm.phone': e.detail.value })
  },

  // 选择头像并上传
  chooseAvatar() {
    wx.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const tempFilePath = res.tempFilePaths[0]
        // 先拿本地路径预览（不依赖远程URL加载）
        this.setData({
          editFormAvatarUrl: tempFilePath,
          avatarUploading: true
        })
        api.uploadImage(tempFilePath).then(uploadRes => {
          if (uploadRes && uploadRes.code === 200 && uploadRes.data && uploadRes.data.url) {
            const relativeUrl = uploadRes.data.url
            // uploadLocalPath 存本机路径，保存成功后用于页面头像显示
            this.uploadLocalPath = tempFilePath
            this.setData({
              'editForm.avatar': relativeUrl,
              avatarUploading: false
            })
          } else {
            this.setData({ avatarUploading: false, editFormAvatarUrl: '' })
            wx.showToast({ title: (uploadRes && uploadRes.msg) || '上传失败', icon: 'none', duration: 2500 })
          }
        }).catch((err) => {
          this.setData({ avatarUploading: false, editFormAvatarUrl: '' })
          wx.showToast({ title: (err && err.msg) || '上传失败，请重试', icon: 'none', duration: 3000 })
        })
      },
      fail: (err) => {
        if (err && err.errMsg && err.errMsg.includes('cancel')) return
        wx.showToast({ title: '选择图片失败', icon: 'none' })
      }
    })
  },

  // 修复头像 URL：相对路径 → 完整 URL
  fixAvatarUrl(url) {
    if (!url) return ''
    if (url.startsWith('http')) return url
    const baseUrl = app.globalData.apiBaseUrl || 'http://localhost:3000'
    return baseUrl + url
  },

  saveProfile() {
    const { name, phone, avatar } = this.data.editForm
    if (!name.trim()) {
      wx.showToast({ title: '姓名不能为空', icon: 'none' })
      return
    }
    if (!/^1[3-9]\d{9}$/.test(phone.trim())) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' })
      return
    }

    const openid = app.getOpenid()
    if (!openid) {
      wx.showToast({ title: '登录信息丢失，请重新登录', icon: 'none' })
      return
    }

    wx.showLoading({ title: '保存中...' })
    api.updateProfile({ openid, name: name.trim(), phone: phone.trim(), avatar: avatar || '' })
      .then(res => {
        wx.hideLoading()
        if (res && res.code === 200) {
          const updated = res.data
          if (!updated) {
            wx.showToast({ title: '服务器返回数据异常', icon: 'none' })
            return
          }
          const userInfo = { id: updated.id, openid: updated.openid, name: updated.name, phone: updated.phone, avatar: updated.avatar || '', user_status: updated.user_status || 'online' }
          app.globalData.userInfo = userInfo
          app.globalData.isLogin = true
          wx.setStorageSync('loginInfo', { userInfo, userStatus: app.globalData.userStatus })

          this.setData({
            userInfo,
            showEditModal: false
          })
          wx.showToast({ title: '保存成功', icon: 'success' })

          // 优先用本机临时路径（刚上传的），避免 <image> 加载远程 IP 失败
          if (this.uploadLocalPath) {
            this.setData({ displayAvatar: this.uploadLocalPath })
            this.uploadLocalPath = null
          } else if (updated.avatar) {
            // 已有头像：下载到本地
            wx.downloadFile({
              url: this.fixAvatarUrl(updated.avatar),
              success: (res) => {
                if (res.statusCode === 200) this.setData({ displayAvatar: res.tempFilePath })
                else this.setData({ displayAvatar: this.fixAvatarUrl(updated.avatar) })
              },
              fail: () => this.setData({ displayAvatar: this.fixAvatarUrl(updated.avatar) })
            })
          }
        } else {
          wx.showToast({ title: (res && res.msg) || '保存失败', icon: 'none', duration: 2500 })
        }
      })
      .catch(err => {
        wx.hideLoading()
        const msg = typeof err === 'string' ? err : (err.msg || err.message || JSON.stringify(err))
        console.error('保存个人资料失败:', err)
        wx.showToast({ title: msg || '保存失败', icon: 'none', duration: 2500 })
      })
  },

  logout() {
    wx.showModal({
      title: '退出登录',
      content: '确定要退出当前账号吗？',
      success: (res) => {
        if (res.confirm) {
          app.logout()
          wx.reLaunch({ url: '/pages/login/login' })
        }
      }
    })
  }
})
