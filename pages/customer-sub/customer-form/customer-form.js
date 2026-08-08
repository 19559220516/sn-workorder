// pages/customer-form/customer-form.js - 新增/编辑客户
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    isEdit: false,
    customerId: null,
    vendorList: [{ name: '暂无维护商' }],
    vendorIndex: 0,
    form: {
      billing_id: '',
      audit_id: '',
      name: '',
      address: '',
      contact_name: '',
      phone: '',
      vendor_name: ''
    }
  },

  onLoad(options) {
    if (!app.checkLogin()) return

    // 加载维护商列表
    this.loadVendors()

    if (options.id) {
      api.getCustomerDetail(options.id)
        .then(res => {
          const c = res.data.customer
          const form = {
            billing_id: c.billing_id || '',
            audit_id: c.audit_id || '',
            name: c.name || '',
            address: c.address || '',
            contact_name: c.contact_name || '',
            phone: c.phone || '',
            vendor_name: c.vendor_name || ''
          }
          // 匹配维护商索引
          let vendorIndex = 0
          this.data.vendorList.forEach((v, idx) => {
            if (v.name === form.vendor_name) vendorIndex = idx
          })
          this.setData({ isEdit: true, customerId: c.id, form, vendorIndex })
        })
        .catch(() => wx.showToast({ title: '加载客户信息失败', icon: 'none' }))
    }
  },

  loadVendors() {
    api.getVendors({ pageSize: 200 })
      .then(res => {
        const list = res.data.list || []
        if (list.length > 0) {
          this.setData({ vendorList: list, vendorIndex: 0 })
        }
      })
      .catch(() => {})
  },

  onInput(e) {
    const { field } = e.currentTarget.dataset
    this.setData({ [`form.${field}`]: e.detail.value })
  },

  onVendorChange(e) {
    const idx = parseInt(e.detail.value)
    this.setData({
      vendorIndex: idx,
      'form.vendor_name': this.data.vendorList[idx].name
    })
  },

  onSave() {
    const { billing_id, name, address, contact_name, phone, vendor_name } = this.data.form
    if (!billing_id.trim()) return wx.showToast({ title: '请输入计费ID', icon: 'none' })
    if (!name.trim()) return wx.showToast({ title: '请输入客户名称', icon: 'none' })
    if (!address.trim()) return wx.showToast({ title: '请输入地址', icon: 'none' })
    if (!contact_name.trim()) return wx.showToast({ title: '请输入联系人', icon: 'none' })
    if (!phone.trim()) return wx.showToast({ title: '请输入联系电话', icon: 'none' })
    if (!vendor_name.trim()) return wx.showToast({ title: '请选择维护商', icon: 'none' })

    const userName = app.getCurrentUser()
    if (!userName) {
      wx.showToast({ title: '登录信息异常，请重新登录', icon: 'none' })
      return
    }

    if (this.data.isEdit) {
      api.updateCustomer(this.data.customerId, this.data.form)
        .then(() => {
          wx.showToast({ title: '修改成功', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 1000)
        })
        .catch(err => {
          console.error('修改客户失败:', err)
          wx.showToast({ title: err.msg || '修改失败', icon: 'none' })
        })
    } else {
      api.createCustomer({ ...this.data.form, createdBy: userName })
        .then(res => {
          console.log('创建客户成功:', res)
          wx.showToast({ title: '创建成功', icon: 'success' })
          setTimeout(() => wx.navigateBack(), 1000)
        })
        .catch(err => {
          console.error('创建客户失败:', err)
          wx.showToast({ title: err.msg || '创建失败', icon: 'none' })
        })
    }
  },

  onCancel() {
    wx.navigateBack()
  }
})
