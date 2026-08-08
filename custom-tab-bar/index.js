Component({
  data: {
    selected: 0,
    list: [
      {
        pagePath: '/pages/workbench/workbench',
        text: '工作台',
        icon: '\ud83d\udee0'
      },
      {
        pagePath: '/pages/customer-list/customer-list',
        text: '客户',
        icon: '\ud83d\udc65'
      },
      {
        pagePath: '/pages/order-list/order-list',
        text: '工单',
        icon: '\ud83d\udccb'
      },
      {
        pagePath: '/pages/statistics/statistics',
        text: '统计',
        icon: '\ud83d\udcca'
      },
      {
        pagePath: '/pages/messages/messages',
        text: '消息',
        icon: '\ud83d\udcec'
      }
    ]
  },
  methods: {
    switchTab(e) {
      const { index, path } = e.currentTarget.dataset
      wx.switchTab({ url: path })
    }
  }
})
