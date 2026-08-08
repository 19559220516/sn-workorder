// pages/statistics/statistics.js - 统计看板
const app = getApp()
const api = require('../../utils/api')

Page({
  data: {
    viewType: 'all',
    timeRange: 'month',
    timeRangeText: '本月',
    trendTitle: '本月趋势',
    stats: { total: 0, completed: 0, processing: 0, pending: 0 },
    typeStats: [],
    totalAmount: 0,
    trendData: []
  },

  onShow() {
    if (!app.checkLogin()) return
    this.computeStats()
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ selected: 3 })
    }
  },

  switchView(e) {
    this.setData({ viewType: e.currentTarget.dataset.type }, () => this.computeStats())
  },

  setTimeRange(e) {
    const range = e.currentTarget.dataset.range
    const map = { week: { text: '本周', title: '本周趋势' }, month: { text: '本月', title: '本月趋势' }, quarter: { text: '本季度', title: '本季度趋势' } }
    this.setData({ timeRange: range, timeRangeText: map[range].text, trendTitle: map[range].title }, () => this.computeStats())
  },

  computeStats() {
    const { viewType, timeRange } = this.data
    const params = { scope: viewType === 'personal' ? 'personal' : 'all', timeRange }
    if (viewType === 'personal') params.createdBy = app.getCurrentUser()

    // 统计数据概览
    api.getStatistics(params)
      .then(res => {
        const d = res.data
        console.log('[统计] 数据:', d)

        // 服务类型分布（确保5种标准类型都存在）
        const allTypes = ['维修', '安装', '保养', '检测', '其他']
        const typeColorMap = {
          '维修': '#F59E0B', '安装': '#3B82F6', '保养': '#10B981', '检测': '#8B5CF6', '其他': '#6B7280'
        }
        const typeMap = {}
        if (d.typeDistribution && d.typeDistribution.length > 0) {
          d.typeDistribution.forEach(t => { typeMap[t.name] = t.count })
        }
        const typeStats = allTypes.map(name => ({
          name,
          count: typeMap[name] || 0,
          color: typeColorMap[name] || '#3B82F6'
        }))
        // 计算最大count用于宽度百分比
        const maxTypeCount = Math.max(...typeStats.map(t => t.count), 1)

        this.setData({
          stats: {
            total: d.total || 0,
            completed: d.completed || 0,
            processing: d.processing || 0,
            pending: d.pending || 0
          },
          totalAmount: d.totalAmount || 0,
          typeStats: typeStats.map(t => ({
            ...t,
            percent: Math.round(t.count / maxTypeCount * 100)
          }))
        })
      })
      .catch(err => {
        console.error('[统计] 加载失败:', err)
        wx.showToast({ title: '统计加载失败', icon: 'none' })
      })

    // 趋势图数据
    api.getStatisticsTrend(params)
      .then(res => {
        const list = res.data || []
        // 根据 timeRange 生成标签
        let trendData
        if (timeRange === 'week') {
          const dayNames = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
          trendData = dayNames.map((label, i) => {
            const item = list[i] || {}
            const count = item.count || 0
            return { label, count, height: Math.max(count * 30 + 10, 6) }
          })
        } else if (timeRange === 'month') {
          const now = new Date()
          const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
          trendData = []
          for (let i = 1; i <= daysInMonth; i++) {
            const item = list[i - 1] || {}
            const count = item.count || 0
            trendData.push({ label: i + '日', count, height: Math.max(count * 6 + 8, 4) })
          }
        } else {
          // quarter: 显示近3个月
          const now = new Date()
          const monthNames = []
          for (let i = 2; i >= 0; i--) {
            const m = new Date(now.getFullYear(), now.getMonth() - i, 1)
            monthNames.push((m.getMonth() + 1) + '月')
          }
          trendData = monthNames.map((label, i) => {
            const item = list[i] || {}
            const count = item.count || 0
            return { label, count, height: Math.max(count * 15 + 16, 10) }
          })
        }
        this.setData({ trendData })
      })
      .catch(err => {
        console.error('[趋势] 加载失败:', err)
        // 后端接口可能暂未部署，前端生成占位数据避免白屏
        this.generateMockTrend()
      })
  },

  // 后端趋势接口不可用时的前端占位数据
  generateMockTrend() {
    const { timeRange } = this.data
    let labels = []
    if (timeRange === 'week') {
      labels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
    } else if (timeRange === 'month') {
      const daysInMonth = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate()
      for (let i = 1; i <= daysInMonth; i++) labels.push(i + '日')
    } else {
      const now = new Date()
      for (let i = 2; i >= 0; i--) {
        const m = new Date(now.getFullYear(), now.getMonth() - i, 1)
        labels.push((m.getMonth() + 1) + '月')
      }
    }
    const trendData = labels.map(label => ({ label, count: 0, height: 6 }))
    this.setData({ trendData })
  },

  doExport() {
    wx.showLoading({ title: '生成报表...' })
    const { viewType, timeRange } = this.data
    const params = { timeRange }
    params.scope = viewType === 'personal' ? 'personal' : 'all'
    if (viewType === 'personal') params.createdBy = app.getCurrentUser()

    api.exportStatistics(params)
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
                success() { wx.showToast({ title: '报表已导出', icon: 'success' }) },
                fail() { wx.showToast({ title: '打开失败', icon: 'none' }) }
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
