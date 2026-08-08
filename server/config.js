// MySQL 数据库配置（生产环境通过环境变量覆盖）
module.exports = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: parseInt(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'sn_aftersales',
  // 连接池配置
  connectionLimit: parseInt(process.env.DB_POOL_SIZE) || 10,
  waitForConnections: true,
  queueLimit: 0,
  // 管理员账号（PC后台登录用）
  adminUser: process.env.ADMIN_USER || 'admin',
  adminPassword: process.env.ADMIN_PASSWORD || 'admin123',
  // JWT 密钥（生产环境必须通过环境变量设置）
  jwtSecret: process.env.JWT_SECRET || 'sn_aftersales_secret_key_2024',
  // 微信小程序配置（用于服务通知推送）
  wxAppId: process.env.WX_APP_ID || '你的小程序AppID',
  wxAppSecret: process.env.WX_APP_SECRET || '你的小程序AppSecret'
}
