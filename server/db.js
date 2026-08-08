// MySQL 连接池
const mysql = require('mysql2/promise')
const config = require('./config')

const pool = mysql.createPool({
  host: config.host,
  port: config.port,
  user: config.user,
  password: config.password,
  database: config.database,
  connectionLimit: config.connectionLimit,
  waitForConnections: config.waitForConnections,
  queueLimit: config.queueLimit
})

// 测试连接
pool.getConnection()
  .then(conn => {
    console.log('MySQL 连接成功')
    conn.release()
  })
  .catch(err => {
    console.error('MySQL 连接失败:', err.message)
  })

module.exports = pool
