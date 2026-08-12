SN 售后工单系统
一套面向企业内部售后服务的微信小程序 + PC 管理后台全栈解决方案,支持工单流转、客户管理、维护商协同、消息通知与数据统计。

功能特性
工单管理:创建 / 编辑 / 跟踪售后工单,支持费用、维护商、图片附件
客户管理:客户档案维护,创建工单时自动关联客户
维护商协同:维护商账号体系,工单可指派维护商处理
角色权限:员工 / 主管 / 管理员三级角色,权限自动识别
消息通知:站内消息,超过 15 天的历史消息自动清理
数据统计:工单 / 客户 / 费用等维度统计分析
在线状态:用户在线 / 离线实时显示,通讯录自动刷新
数据导出:Excel 导出工单、客户等数据
PC管理后台:独立的 Web 管理界面,支持批量操作、按 ID 排序编号

技术栈
| 端 | 技术 |
|----|------|
| 小程序端 | 微信原生小程序(含分包、自定义 tabBar) |
| 后端 | Node.js + Express |
| 数据库 | MySQL 8.0 |
| PC 管理后台 | 原生 HTML / CSS / JavaScript |
| 部署 | Docker、PM2(ecosystem.config.js)、Nginx |

项目结构
```
miniprogram-1/
├── pages/               # 小程序页面(主包)
│   ├── login/           # 登录
│   ├── workbench/       # 工作台
│   ├── customer-list/   # 客户列表
│   ├── order-list/      # 工单列表
│   ├── statistics/      # 统计
│   └── messages/        # 消息
│   ├── order-sub/       # 分包:新建/详情工单
│   ├── customer-sub/    # 分包:新建/详情客户
│   └── user-sub/        # 分包:个人中心/通讯录
├── components/          # 自定义组件(navigation-bar 等)
├── custom-tab-bar/      # 自定义底部导航
├── server/              # Node.js 后端
│   ├── routes/          # API 路由(auth/customers/orders/...)
│   ├── database.sql     # 数据库初始化脚本
│   ├── db.js            # 数据库连接
│   ├── Dockerfile       # 容器化部署
│   └── ecosystem.config.js # PM2 配置
├── web-admin/           # PC 管理后台(静态页面)
├── prototype/           # 项目展示原型页
└── utils/               # 小程序工具库(api 请求等)
```

 快速开始

 环境要求
- Node.js ≥ 14
- MySQL ≥ 8.0
- 微信开发者工具(最新稳定版)

 1. 初始化数据库
```bash
# 方式一:执行初始化脚本
mysql -u root -p < server/database.sql

# 方式二:启动后端自动建表(server 会自动补建缺失表)
```

 2. 启动后端服务
```bash
cd server
npm install
npm start
```

启动成功后访问 `http://localhost:3000`:

- 后端 API:`http://localhost:3000/api/...`
- PC 管理后台:`http://localhost:3000/admin`
- 数据库配置在 `server/db.js` 或 `.env`(库名 `sn_aftersales`)

 3. 运行小程序
1. 用微信开发者工具导入项目根目录
2. 在 `app.js` 中修改 `apiBaseUrl` 为你本机 / 服务器的地址(局域网真机调试填电脑 IP):
```js
globalData: {
  apiBaseUrl: 'http://192.168.x.x:3000'  // 改成实际地址
}
```
3. 编译即可运行

> 注意:真机调试时手机与电脑需处于同一 WiFi;线上部署需将接口域名配置到小程序后台「服务器域名」白名单。

 4. PC 管理后台

后端启动后直接访问 `http://localhost:3000/admin`,管理员登录后即可管理客户、工单、用户、维护商。

## 配置说明

| 配置项 | 位置 | 说明 |
|--------|------|------|
| 接口地址 | 小程序 `app.js` | `apiBaseUrl` 改成实际服务地址 |
| 数据库连接 | `server/db.js` 或 `.env` | MySQL 账号密码、库名 `sn_aftersales` |
| 服务端口 | `server/app.js` | 默认 `3000` |
| 小程序 AppID | `project.config.json` | 替换为你自己的 AppID |

部署
Docker
```bash
cd server
docker build -t sn-aftersales .
docker run -d -p 3000:3000 --name sn-aftersales sn-aftersales
```

PM2 + Nginx
```bash
cd server
npm install -g pm2
pm2 start ecosystem.config.js
# Nginx 配置参考 server/nginx.conf
```

相关说明

本项目为内部业务系统,登录基于微信OpenID,一个微信账号绑定一个用户
工单创建时自动关联客户,无需手动建档
消息与工单数据超过 15 天自动清理(消息)

License
MIT
