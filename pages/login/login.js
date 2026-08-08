// pages/login/login.js
const app = getApp()

Page({
  data: {
    loading: false
  },

  onLoad() {
    // 已有登录信息，直接跳转首页，无需重新登录
    if (app.isAlreadyLogin()) {
      wx.switchTab({ url: '/pages/workbench/workbench' })
      return
    }
    // 兜底检查：storage 中有持久化 openid 也表示之前登录过
    const devOpenid = wx.getStorageSync('_dev_openid_persist')
    if (devOpenid) {
      console.log('[login] 检测到持久化 openid，进入快速登录...')
    }
  },

  onWechatLogin() {
    if (this.data.loading) return
    this.setData({ loading: true })

    wx.login({
      success: (res) => {
        if (res.code) {
          app.login(res.code)
            .then((result) => {
              this.setData({ loading: false })
              this.completeLogin(result.data)
            })
            .catch((err) => {
              this.setData({ loading: false })
              console.error('登录失败:', err)
              wx.showModal({
                title: '连接失败',
                content: '无法连接服务器，请确认电脑和手机在同一WiFi下。\n\n是否使用调试模式继续？',
                confirmText: '调试模式',
                cancelText: '重试',
                success: (modalRes) => {
                  if (modalRes.confirm) {
                    const devUser = { id: 999, openid: 'dev_user', name: '测试用户', phone: '13800000000', user_status: 'online' }
                    this.completeLogin(devUser)
                  }
                }
              })
            })
        } else {
          this.handleFail('获取微信授权失败')
        }
      },
      fail: (err) => {
        console.error(err)
        if (err.errMsg && err.errMsg.includes('devtools')) {
          const devUser = { id: 999, openid: 'dev_user', name: '测试用户', phone: '13800000000', user_status: 'online' }
          this.completeLogin(devUser)
          wx.showToast({ title: '调试模式', icon: 'none', duration: 1000 })
        } else {
          this.handleFail('微信登录失败')
        }
      }
    })
  },

  handleFail(msg) {
    wx.showToast({ title: msg, icon: 'none' })
    this.setData({ loading: false })
  },

  completeLogin(userInfo) {
    app.setLoginInfo(userInfo)
    wx.switchTab({ url: '/pages/workbench/workbench' })
  }
})
