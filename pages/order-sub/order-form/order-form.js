// pages/order-form/order-form.js - 新建/编辑工单
const app = getApp()
const api = require('../../utils/api')
const subscribe = require('../../utils/subscribe')

const TYPE_OPTIONS = ['维修', '安装', '保养', '检测', '其他']
const PRIORITY_OPTIONS = ['低', '中', '高']
const PRIORITY_MAP = { '低': 'low', '中': 'medium', '高': 'high' }
const PRIORITY_REV = { 'low': '低', 'medium': '中', 'high': '高' }

Page({
  data: {
    isEdit: false,
    orderId: null,
    typeOptions: TYPE_OPTIONS,
    typeIndex: 0,
    priorityOptions: PRIORITY_OPTIONS,
    priorityIndex: 1,
    customerList: [],
    customerIndex: 0,
    imageList: [],
    uploading: false,
    form: { title: '', customerName: '', customerId: '', type: '维修', priority: 'medium', cost: '', assignedTo: '', vendorName: '', description: '' }
  },

  onLoad(options) {
    if (!app.checkLogin()) return

    // 加载客户列表
    this.loadCustomers()

    // 编辑模式
    if (options.id) {
      api.getOrderDetail(options.id)
        .then(res => {
          const order = res.data.order
          const typeIdx = TYPE_OPTIONS.indexOf(order.type)
          const priorityLabel = PRIORITY_REV[order.priority] || '中'
          const priorityIdx = PRIORITY_OPTIONS.indexOf(priorityLabel)
          // 解析已有图片
          let imageList = []
          if (order.images) {
            try { imageList = JSON.parse(order.images) } catch (e) { imageList = [] }
          }
          // 补全为完整 URL
          const baseUrl = api.getDownloadUrl('')
          imageList = imageList.map(u => u.startsWith('http') ? u : (baseUrl + u))
          this.setData({
            isEdit: true, orderId: order.id,
            typeIndex: typeIdx >= 0 ? typeIdx : 0,
            priorityIndex: priorityIdx >= 0 ? priorityIdx : 1,
            imageList,
            form: {
              title: order.title, type: order.type, priority: order.priority,
              customerName: order.customer_name || '',
              customerId: order.customer_id || '',
              cost: order.cost || '', assignedTo: order.assigned_to || '',
              vendorName: order.vendor_name || '', description: order.description
            }
          })
          // 匹配客户索引
          this.matchCustomerIndex(order.customer_name || '')
        })
        .catch(() => wx.showToast({ title: '加载工单失败', icon: 'none' }))
    }

    // 预填客户名（从其他页面跳转时带参数）
    if (options.customerName) {
      this.setData({ 'form.customerName': options.customerName })
      this.matchCustomerIndex(options.customerName)
    }
  },

  loadCustomers() {
    api.getCustomers({ pageSize: 500 })
      .then(res => {
        const list = res.data.list || []
        if (list.length > 0) {
          this.setData({ customerList: list })
        }
      })
      .catch(() => {})
  },

  matchCustomerIndex(name) {
    if (!name) return
    const idx = this.data.customerList.findIndex(c => c.name === name)
    if (idx >= 0) {
      this.setData({ customerIndex: idx })
    }
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onCustomerChange(e) {
    const idx = parseInt(e.detail.value)
    const customer = this.data.customerList[idx]
    if (customer) {
      this.setData({
        customerIndex: idx,
        'form.customerName': customer.name,
        'form.customerId': customer.id,
        'form.vendorName': customer.vendor_name || this.data.form.vendorName
      })
    }
  },

  onTypeChange(e) {
    const idx = parseInt(e.detail.value)
    this.setData({ typeIndex: idx, 'form.type': TYPE_OPTIONS[idx] })
  },

  onPriorityChange(e) {
    const idx = parseInt(e.detail.value)
    this.setData({ priorityIndex: idx, 'form.priority': PRIORITY_MAP[PRIORITY_OPTIONS[idx]] })
  },

  // 图片上传
  chooseImage() {
    wx.chooseImage({
      count: 9 - this.data.imageList.length,
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.uploadImages(res.tempFilePaths)
      },
      fail: (err) => {
        if (err.errMsg && err.errMsg.includes('cancel')) return
        wx.showToast({ title: '选择图片失败', icon: 'none' })
      }
    })
  },

  uploadImages(paths) {
    wx.showLoading({ title: '上传中...' })
    this.setData({ uploading: true })
    const baseUrl = api.getDownloadUrl('')

    const uploadTasks = paths.map(p => {
      return api.uploadImage(p).then(res => {
        let url = res.data && res.data.url ? res.data.url : res.data
        // 补齐为完整 URL（小程序 <image> 不支持相对路径）
        if (url && url.startsWith('/uploads/')) {
          url = baseUrl + url
        }
        return url
      }).catch(err => {
        console.error('上传失败:', err)
        return null
      })
    })

    Promise.all(uploadTasks).then(urls => {
      wx.hideLoading()
      this.setData({ uploading: false })
      const validUrls = urls.filter(u => u)
      if (validUrls.length > 0) {
        this.setData({ imageList: [...this.data.imageList, ...validUrls] })
        wx.showToast({ title: `已上传${validUrls.length}张`, icon: 'success' })
      } else {
        wx.showToast({ title: '上传失败，请重试', icon: 'none' })
      }
    })
  },

  removeImage(e) {
    const idx = e.currentTarget.dataset.index
    const list = [...this.data.imageList]
    list.splice(idx, 1)
    this.setData({ imageList: list })
  },

  previewImage(e) {
    wx.previewImage({
      current: e.currentTarget.dataset.url,
      urls: this.data.imageList
    })
  },

  onSubmit() {
    const { form, imageList } = this.data
    if (!form.customerName || !form.customerName.trim()) return wx.showToast({ title: '请选择客户', icon: 'none' })
    if (!form.title.trim()) return wx.showToast({ title: '请输入工单标题', icon: 'none' })

    const userName = app.getCurrentUser()
    if (!userName) {
      wx.showToast({ title: '登录信息异常，请重新登录', icon: 'none' })
      return
    }

    const baseData = {
      customerId: form.customerId || 0,
      customerName: form.customerName.trim(),
      cost: form.cost ? parseFloat(form.cost) : null,
      assignedTo: form.assignedTo || '',
      vendorName: form.vendorName || '',
      // 存储时去掉完整 URL 前缀，只保留相对路径
      images: imageList.length > 0 ? imageList.map(u => u.replace(app.globalData.apiBaseUrl, '')) : [],
      title: form.title.trim(),
      type: form.type,
      priority: form.priority,
      description: form.description || ''
    }

    if (this.data.isEdit) {
      api.updateOrder(this.data.orderId, baseData)
        .then(() => {
          wx.showToast({ title: '修改成功', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 1000)
        }).catch(err => {
          console.error('修改工单失败:', err)
          wx.showToast({ title: err.msg || '修改失败', icon: 'none' })
        })
    } else {
      api.createOrder({
        ...baseData,
        status: 'pending',
        createdBy: userName,
        assignedTo: form.assignedTo || userName
      }).then(res => {
        console.log('创建工单成功:', res)
        wx.showToast({ title: '工单创建成功', icon: 'success' })
        subscribe.subscribeOnOrderCreate()
        setTimeout(() => {
          wx.navigateTo({ url: `/pages/order-sub/order-detail/order-detail?id=${res.data.id}` })
        }, 1000)
      }).catch(err => {
        console.error('创建工单失败:', err)
        wx.showToast({ title: err.msg || '创建失败', icon: 'none' })
      })
    }
  },

  onCancel() {
    wx.navigateBack()
  }
})
