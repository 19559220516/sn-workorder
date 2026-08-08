// server/routes/upload.js - 图片上传
const router = require('express').Router()
const multer = require('multer')
const path = require('path')
const fs = require('fs')

// 确保上传目录存在
const uploadDir = path.join(__dirname, '..', 'uploads')
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir)

// 存储配置：文件名 = 时间戳_随机数.后缀
const storage = multer.diskStorage({
  destination: uploadDir,
  filename(req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg'
    const name = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`
    cb(null, name)
  }
})

// 限制：单文件最大 5MB，仅图片
const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter(req, file, cb) {
    const allowed = ['.jpg', '.jpeg', '.png', '.gif', '.webp']
    const ext = path.extname(file.originalname).toLowerCase()
    if (allowed.includes(ext) || (file.mimetype || '').startsWith('image/')) {
      cb(null, true)
    } else {
      cb(new Error('仅支持图片格式'))
    }
  }
})

// 单图上传
router.post('/image', (req, res, next) => {
  upload.single('file')(req, res, (err) => {
    if (err) {
      // multer 错误统一返回 JSON
      if (err.code === 'LIMIT_FILE_SIZE') {
        return res.json({ code: 400, msg: '图片大小不能超过 5MB' })
      }
      console.error('[上传错误]', err.message || err)
      return res.json({ code: 400, msg: err.message || '文件上传失败' })
    }
    if (!req.file) return res.json({ code: 400, msg: '未接收到文件' })
    const url = `/uploads/${req.file.filename}`
    console.log('[上传]', req.file.originalname, '->', url)
    res.json({ code: 200, msg: 'ok', data: { url, filename: req.file.filename } })
  })
})

// Base64 上传（绕过 wx.uploadFile 2MB 限制）
router.post('/base64', (req, res) => {
  const { image } = req.body
  if (!image) return res.json({ code: 400, msg: '缺少图片数据' })

  // 去掉可能的 data:image/...;base64, 前缀
  const base64Data = image.replace(/^data:image\/\w+;base64,/, '')
  const buffer = Buffer.from(base64Data, 'base64')

  if (buffer.length > 10 * 1024 * 1024) {
    return res.json({ code: 400, msg: '图片大小不能超过 10MB' })
  }

  const filename = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}.jpg`
  const filePath = path.join(uploadDir, filename)

  fs.writeFile(filePath, buffer, (err) => {
    if (err) {
      console.error('[base64上传] 写入失败:', err.message)
      return res.json({ code: 500, msg: '文件保存失败' })
    }
    const url = `/uploads/${filename}`
    console.log('[base64上传] ->', url, `(${(buffer.length / 1024).toFixed(0)}KB)`)
    res.json({ code: 200, msg: 'ok', data: { url, filename } })
  })
})

module.exports = router
