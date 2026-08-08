// server/routes/permissions.js - 权限管理（内部使用，所有用户均等）
const router = require('express').Router()

// 所有用户拥有同等权限，无需角色区分
function roleMiddleware(req, res, next) {
  next()
}

module.exports = { router, requireRole: () => roleMiddleware, roleMiddleware }
