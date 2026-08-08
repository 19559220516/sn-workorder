// server/routes/statistics.js - 数据统计
const router = require('express').Router()
const pool = require('../db')

// 获取统计数据
router.get('/dashboard', async (req, res) => {
  try {
    const { createdBy, scope, timeRange } = req.query // scope: 'personal' | 'all'

    let condition = ''
    let params = []

    if (scope === 'personal' && createdBy) {
      condition = 'WHERE created_by = ?'
      params.push(createdBy)
    }

    // 时间范围筛选
    let timeCondition = ''
    const now = new Date()
    if (timeRange === 'week') {
      const dayOfWeek = now.getDay() || 7 // 周日为7
      const monday = new Date(now)
      monday.setDate(now.getDate() - dayOfWeek + 1)
      monday.setHours(0, 0, 0, 0)
      timeCondition = condition ? `${condition} AND created_at >= ?` : 'WHERE created_at >= ?'
      params.push(monday.toISOString().slice(0, 19).replace('T', ' '))
    } else if (timeRange === 'month') {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      timeCondition = condition ? `${condition} AND created_at >= ?` : 'WHERE created_at >= ?'
      params.push(monthStart.toISOString().slice(0, 19).replace('T', ' '))
    } else if (timeRange === 'quarter') {
      const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
      timeCondition = condition ? `${condition} AND created_at >= ?` : 'WHERE created_at >= ?'
      params.push(quarterStart.toISOString().slice(0, 19).replace('T', ' '))
    }

    const finalCondition = timeCondition || condition

    // 各状态工单数量
    const [statusRows] = await pool.query(
      `SELECT status, COUNT(*) AS count FROM orders ${finalCondition} GROUP BY status`,
      params
    )

    // 总工单数
    const [totalRows] = await pool.query(`SELECT COUNT(*) AS total FROM orders ${finalCondition}`, params)

    // 本月完工数
    const monthCondition = finalCondition
      ? `${finalCondition} AND status = 'completed' AND MONTH(created_at) = MONTH(CURDATE())`
      : `WHERE status = 'completed' AND MONTH(created_at) = MONTH(CURDATE())`
    const [completedRows] = await pool.query(
      `SELECT COUNT(*) AS count FROM orders ${monthCondition}`,
      params
    )

    // 跟进记录总数
    const [recordRows] = await pool.query(
      `SELECT COUNT(*) AS count FROM order_records WHERE order_id IN (SELECT id FROM orders ${finalCondition})`,
      params
    )

    const statusMap = {}
    statusRows.forEach(r => { statusMap[r.status] = r.count })

    // 服务金额汇总（所有工单金额总和，未填写的视为0）
    const [amountRows] = await pool.query(
      `SELECT COALESCE(SUM(cost), 0) AS totalAmount FROM orders ${finalCondition}`,
      params
    )

    // 已完成工单金额
    const [completedAmountRows] = await pool.query(
      `SELECT COALESCE(SUM(cost), 0) AS completedAmount FROM orders ${finalCondition || 'WHERE 1=1'} AND status = 'completed'`,
      finalCondition ? params : []
    )

    // 待处理+处理中工单金额（待收款）
    const queryParams = finalCondition ? [...params] : []
    const [pendingAmountRows] = await pool.query(
      `SELECT COALESCE(SUM(cost), 0) AS pendingAmount FROM orders ${finalCondition || 'WHERE 1=1'} AND status IN ('pending', 'processing')`,
      queryParams
    )

    // 服务类型分布
    const [typeRows] = await pool.query(
      `SELECT type AS name, COUNT(*) AS count FROM orders ${finalCondition || 'WHERE 1=1'} AND type IS NOT NULL AND type != '' GROUP BY type ORDER BY count DESC`,
      params
    )

    res.json({
      code: 200, msg: 'ok',
      data: {
        total: totalRows[0].total,
        pending: statusMap.pending || 0,
        processing: statusMap.processing || 0,
        completed: statusMap.completed || 0,
        cancelled: statusMap.cancelled || 0,
        monthCompleted: completedRows[0].count,
        totalRecords: recordRows[0].count,
        totalAmount: amountRows[0].totalAmount || 0,
        completedAmount: completedAmountRows[0].completedAmount || 0,
        pendingAmount: pendingAmountRows[0].pendingAmount || 0,
        typeDistribution: typeRows
      }
    })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 获取趋势数据（按时间范围分组统计）
router.get('/trend', async (req, res) => {
  try {
    const { scope, createdBy, timeRange } = req.query
    let condition = ''
    let params = []

    if (scope === 'personal' && createdBy) {
      condition = 'WHERE created_by = ?'
      params.push(createdBy)
    }

    const now = new Date()
    let groupBy, startDate, resultLabels

    if (timeRange === 'week') {
      // 本周：按星期几分组
      const dayOfWeek = now.getDay() || 7
      const monday = new Date(now)
      monday.setDate(now.getDate() - dayOfWeek + 1)
      monday.setHours(0, 0, 0, 0)
      startDate = monday.toISOString().slice(0, 19).replace('T', ' ')
      groupBy = 'DAYOFWEEK(created_at)'
      resultLabels = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
      // MySQL DAYOFWEEK: 1=周日, 2=周一 ... 7=周六
    } else if (timeRange === 'month') {
      // 本月：按日期分组
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
      startDate = monthStart.toISOString().slice(0, 19).replace('T', ' ')
      groupBy = 'DAY(created_at)'
      const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
      resultLabels = []
      for (let i = 1; i <= daysInMonth; i++) resultLabels.push(i + '日')
    } else {
      // 本季度：按月份分组
      const quarterStart = new Date(now.getFullYear(), Math.floor(now.getMonth() / 3) * 3, 1)
      startDate = quarterStart.toISOString().slice(0, 19).replace('T', ' ')
      groupBy = 'MONTH(created_at)'
      resultLabels = []
      for (let i = 2; i >= 0; i--) {
        const m = new Date(now.getFullYear(), now.getMonth() - i, 1)
        resultLabels.push((m.getMonth() + 1) + '月')
      }
    }

    const timeCondition = condition
      ? `${condition} AND created_at >= ?`
      : 'WHERE created_at >= ?'
    params.push(startDate)

    const [rows] = await pool.query(
      `SELECT ${groupBy} AS grp, COUNT(*) AS count FROM orders ${timeCondition} GROUP BY ${groupBy} ORDER BY grp`,
      params
    )

    // 映射到标签数组
    const countMap = {}
    rows.forEach(r => { countMap[r.grp] = r.count })

    let trendData
    if (timeRange === 'week') {
      // DAYOFWEEK: MySQL 1=周日, 2=周一...7=周六 → 前端 [周一,周二,...周日]
      const mysqlOrder = [2, 3, 4, 5, 6, 7, 1] // 对应前端标签顺序
      trendData = resultLabels.map((label, i) => ({ label, count: countMap[mysqlOrder[i]] || 0 }))
    } else {
      trendData = resultLabels.map((label, i) => {
        const key = timeRange === 'month' ? (i + 1) : parseInt(label)
        return { label, count: countMap[key] || 0 }
      })
    }

    res.json({ code: 200, msg: 'ok', data: trendData })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
