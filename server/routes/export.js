// server/routes/export.js - Excel 导出
const router = require('express').Router()
const ExcelJS = require('exceljs')
const path = require('path')
const fs = require('fs')
const pool = require('../db')

// 确保导出目录存在
const exportDir = path.join(__dirname, '..', 'exports')
if (!fs.existsSync(exportDir)) fs.mkdirSync(exportDir)

// 清空旧的导出文件（超过10分钟的文件）
function cleanOldExports() {
  const now = Date.now()
  fs.readdirSync(exportDir).forEach(file => {
    const filePath = path.join(exportDir, file)
    if (now - fs.statSync(filePath).mtimeMs > 10 * 60 * 1000) {
      fs.unlinkSync(filePath)
    }
  })
}

// 生成导出文件并返回下载地址
async function genExport(sheetName, headers, rows, filename) {
  cleanOldExports()

  const workbook = new ExcelJS.Workbook()
  const sheet = workbook.addWorksheet(sheetName)

  // 表头样式
  sheet.columns = headers.map(h => ({ header: h, key: h, width: 18 }))
  const headerRow = sheet.getRow(1)
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
  headerRow.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1890FF' } }
  headerRow.alignment = { vertical: 'middle', horizontal: 'center' }
  headerRow.height = 30

  // 数据行
  rows.forEach((row, idx) => {
    const r = sheet.addRow(row)
    r.alignment = { vertical: 'middle', horizontal: 'center' }
    r.font = { size: 11 }
    // 奇偶行交替背景色
    if (idx % 2 === 0) {
      r.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF5F7FA' } }
    }
  })

  // 边框
  const lastRow = rows.length + 1
  for (let i = 1; i <= lastRow; i++) {
    const row = sheet.getRow(i)
    for (let j = 1; j <= headers.length; j++) {
      row.getCell(j).border = {
        top: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        left: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        bottom: { style: 'thin', color: { argb: 'FFD9D9D9' } },
        right: { style: 'thin', color: { argb: 'FFD9D9D9' } }
      }
    }
  }

  const filePath = path.join(exportDir, filename)
  await workbook.xlsx.writeFile(filePath)
  return `/exports/${filename}`
}

// 导出工单列表
router.post('/orders', async (req, res) => {
  try {
    const { createdBy, status, priority, keyword, startDate, endDate } = req.body || {}

    let sql = 'SELECT * FROM orders WHERE 1=1'
    const params = []

    if (createdBy) { sql += ' AND created_by = ?'; params.push(createdBy) }
    if (status)    { sql += ' AND status = ?'; params.push(status) }
    if (priority)  { sql += ' AND priority = ?'; params.push(priority) }
    if (keyword)   { sql += ' AND title LIKE ?'; params.push(`%${keyword}%`) }
    if (startDate) { sql += ' AND DATE(created_at) >= ?'; params.push(startDate) }
    if (endDate)   { sql += ' AND DATE(created_at) <= ?'; params.push(endDate) }

    sql += ' ORDER BY id DESC'

    const [rows] = await pool.query(sql, params)

    const headers = ['ID', '工单标题', '客户名称', '工单类型', '优先级', '状态', '创建人', '负责人', '创建时间']
    const data = rows.map(r => [
      r.id,
      r.title,
      r.customer_name,
      r.type,
      r.priority,
      r.status,
      r.created_by,
      r.assigned_to,
      r.created_at
    ])

    const filename = `工单导出_${Date.now()}.xlsx`
    const url = await genExport('工单列表', headers, data, filename)
    res.json({ code: 200, msg: 'ok', data: { filename, url } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 导出统计数据
router.post('/statistics', async (req, res) => {
  try {
    const { createdBy, scope, timeRange } = req.body || {}

    let condition = ''
    const params = []
    if (scope === 'personal' && createdBy) {
      condition = 'WHERE created_by = ?'
      params.push(createdBy)
    }

    // 各状态统计
    const [statusRows] = await pool.query(
      `SELECT status, COUNT(*) AS count FROM orders ${condition} GROUP BY status`,
      params
    )
    // 总数
    const [totalRows] = await pool.query(`SELECT COUNT(*) AS total FROM orders ${condition}`, params)
    // 全部工单数据
    const [orders] = await pool.query(`SELECT * FROM orders ${condition} ORDER BY id DESC`, params)

    const wb = new ExcelJS.Workbook()

    // Sheet1: 统计概览
    const sheet1 = wb.addWorksheet('统计概览')
    const statusMap = {}
    statusRows.forEach(r => { statusMap[r.status] = r.count })

    sheet1.columns = [
      { header: '指标', key: 'label', width: 20 },
      { header: '数值', key: 'value', width: 15 }
    ]
    const headerRow1 = sheet1.getRow(1)
    headerRow1.font = { bold: true, size: 12 }
    headerRow1.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1890FF' } }
    headerRow1.getCell(1).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
    headerRow1.getCell(2).font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }

    ;[
      ['总工单数', totalRows[0].total],
      ['待处理', statusMap.pending || 0],
      ['处理中', statusMap.processing || 0],
      ['已完成', statusMap.completed || 0],
      ['已取消', statusMap.cancelled || 0]
    ].forEach(row => sheet1.addRow(row))

    // Sheet2: 工单明细
    const sheet2 = wb.addWorksheet('工单明细')
    const detailHeaders = ['ID', '工单标题', '客户名称', '类型', '优先级', '状态', '创建人', '创建时间']
    sheet2.columns = detailHeaders.map(h => ({ header: h, key: h, width: 18 }))
    const headerRow2 = sheet2.getRow(1)
    headerRow2.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 }
    headerRow2.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1890FF' } }
    headerRow2.alignment = { vertical: 'middle', horizontal: 'center' }

    orders.forEach(r => {
      sheet2.addRow([r.id, r.title, r.customer_name, r.type, r.priority, r.status, r.created_by, r.created_at])
    })

    const filename = `统计报表_${Date.now()}.xlsx`
    const filePath = path.join(exportDir, filename)
    await wb.xlsx.writeFile(filePath)

    cleanOldExports()
    res.json({ code: 200, msg: 'ok', data: { filename, url: `/exports/${filename}` } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 导出客户列表
router.post('/customers', async (req, res) => {
  try {
    const { keyword, startDate, endDate } = req.body || {}

    let sql = 'SELECT * FROM customers WHERE 1=1'
    const params = []

    if (keyword) {
      sql += ' AND (name LIKE ? OR company LIKE ? OR phone LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw, kw)
    }
    if (startDate) { sql += ' AND DATE(created_at) >= ?'; params.push(startDate) }
    if (endDate)   { sql += ' AND DATE(created_at) <= ?'; params.push(endDate) }

    sql += ' ORDER BY id DESC'

    const [rows] = await pool.query(sql, params)

    const headers = ['ID', '客户名称', '联系电话', '公司名称', '地址', '创建人', '创建时间']
    const data = rows.map(r => [
      r.id,
      r.name,
      r.phone,
      r.company,
      r.address,
      r.created_by,
      r.created_at
    ])

    const filename = `客户导出_${Date.now()}.xlsx`
    const url = await genExport('客户列表', headers, data, filename)
    res.json({ code: 200, msg: 'ok', data: { filename, url } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

// 导出用户列表
router.post('/users', async (req, res) => {
  try {
    const { keyword, role, status } = req.body || {}

    let sql = 'SELECT * FROM users WHERE 1=1'
    const params = []

    if (keyword) {
      sql += ' AND (name LIKE ? OR phone LIKE ?)'
      const kw = `%${keyword}%`
      params.push(kw, kw)
    }
    if (role) { sql += ' AND role = ?'; params.push(role) }
    if (status !== undefined && status !== '') { sql += ' AND status = ?'; params.push(parseInt(status)) }

    sql += ' ORDER BY id DESC'

    const [rows] = await pool.query(sql, params)

    const headers = ['ID', '姓名', '手机号', '角色', '状态', 'OpenID', '创建时间']
    const data = rows.map(r => [
      r.id,
      r.name,
      r.phone,
      r.role === 'admin' ? '管理员' : '普通用户',
      r.status === 1 ? '启用' : '禁用',
      r.openid,
      r.created_at
    ])

    const filename = `用户导出_${Date.now()}.xlsx`
    const url = await genExport('用户列表', headers, data, filename)
    res.json({ code: 200, msg: 'ok', data: { filename, url } })
  } catch (err) {
    res.json({ code: 500, msg: err.message })
  }
})

module.exports = router
