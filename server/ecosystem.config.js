// PM2 生产环境部署配置
// 使用: pm2 start ecosystem.config.js

module.exports = {
  apps: [{
    name: 'sn-aftersales',
    script: 'app.js',
    cwd: __dirname,
    // 使用 dotenv 加载环境变量（需 npm i dotenv --save）
    // 或直接设置环境变量:
    env: {
      NODE_ENV: 'production',
      DB_HOST: '127.0.0.1',
      DB_PORT: '3306',
      DB_USER: 'snadmin',
      DB_PASSWORD: '替换为数据库密码',
      DB_NAME: 'sn_aftersales',
      JWT_SECRET: '替换为随机32位字符串',
      ADMIN_USER: 'admin',
      ADMIN_PASSWORD: '替换为管理密码'
    },
    // 自动重启配置
    max_memory_restart: '500M',
    log_date_format: 'YYYY-MM-DD HH:mm:ss',
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    // 开机自启
    autorestart: true,
    max_restarts: 10,
    min_uptime: '10s'
  }]
}
