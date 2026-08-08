// web-admin/app.js - PC后台管理 SPA 主逻辑
const API_BASE = '/api'

// ===================== 工具函数 =====================
function $(sel) { return document.querySelector(sel) }
function $$(sel) { return document.querySelectorAll(sel) }

function getToken() { return localStorage.getItem('admin_token') }
function setToken(t) { localStorage.setItem('admin_token', t) }
function clearToken() { localStorage.removeItem('admin_token') }
function getAdminUser() { return localStorage.getItem('admin_user') || 'admin' }
function setAdminUser(u) { localStorage.setItem('admin_user', u) }
function clearAdminUser() { localStorage.removeItem('admin_user') }
function getLastLogin() { return localStorage.getItem('admin_last_login') || '' }
function setLastLogin(t) { localStorage.setItem('admin_last_login', t) }

async function request(url, method = 'GET', data = null) {
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' }
  }
  const token = getToken()
  if (token) opts.headers['Authorization'] = 'Bearer ' + token
  if (data && (method === 'POST' || method === 'PUT')) opts.body = JSON.stringify(data)

  try {
    const res = await fetch(API_BASE + url, opts)
    const json = await res.json()
    if (json.code === 401) {
      clearToken()
      showLogin()
      throw new Error('登录已过期')
    }
    if (json.code !== 200) throw new Error(json.msg || '请求失败')
    return json
  } catch (err) {
    if (err.message !== '登录已过期') showToast(err.message, 'error')
    throw err
  }
}

function showToast(msg, type = 'success') {
  const t = document.createElement('div')
  t.className = 'toast ' + type
  t.textContent = msg
  document.body.appendChild(t)
  setTimeout(() => t.remove(), 2500)
}

function showLoading() { $('#loadingToast').style.display = 'flex' }
function hideLoading() { $('#loadingToast').style.display = 'none' }

// ===================== 模态框 =====================
let _modalConfirmCallback = null

function showModal(title, bodyHTML, footerHTML) {
  $('#modalTitle').textContent = title
  $('#modalBody').innerHTML = bodyHTML
  $('#modalFooter').innerHTML = footerHTML
  $('#modalOverlay').style.display = 'flex'
}
function closeModal() {
  $('#modalOverlay').style.display = 'none'
  _modalConfirmCallback = null
}

// 供HTML中模态框确定按钮调用
window.confirmModal = function() {
  if (_modalConfirmCallback) {
    _modalConfirmCallback()
    _modalConfirmCallback = null
  }
  closeModal()
}

// 确认对话框
function showConfirm(title, message, onOk) {
  _modalConfirmCallback = onOk
  showModal(title,
    '<div class="confirm-body"><p>' + message + '</p></div>',
    '<button class="btn btn-secondary" onclick="closeModal()">取消</button>' +
    '<button class="btn btn-primary" onclick="confirmModal()">确定</button>'
  )
}

// 账户设置入口
window.openAccountSettings = function() {
  showAccountModal()
}

// ===================== 登录 =====================
function showLogin() {
  $('#loginPage').style.display = 'flex'
  $('#adminWrapper').style.display = 'none'
}

window.doLogin = async function() {
  const username = $('#loginUsername').value.trim()
  const password = $('#loginPassword').value
  if (!username || !password) {
    $('#loginError').textContent = '请输入用户名和密码'
    return
  }
  $('#loginError').textContent = ''
  try {
    const res = await fetch(API_BASE + '/admin/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    })
    const json = await res.json()
    if (json.code === 200) {
      setToken(json.data.token)
      setAdminUser(json.data.username)
      if (json.data.lastLoginAt) setLastLogin(json.data.lastLoginAt)
      $('#loginPage').style.display = 'none'
      $('#adminWrapper').style.display = 'flex'
      updateTopbarUser()
      navigate() // 加载默认页面
    } else {
      $('#loginError').textContent = json.msg || '登录失败'
    }
  } catch (err) {
    $('#loginError').textContent = '网络连接失败，请检查服务是否启动'
  }
}

window.doLogout = function() {
  showConfirm('退出登录', '确定要退出登录吗？', async () => {
    await fetch(API_BASE + '/admin/logout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() }
    }).catch(() => {})
    clearToken()
    clearAdminUser()
    showLogin()
  })
}

function updateTopbarUser() {
  const el = $('#headerUserName')
  if (el) el.textContent = getAdminUser()
}

// ===================== 账户信息弹窗 =====================
window.showAccountModal = function() {
  const username = getAdminUser()
  const lastLogin = getLastLogin()

  showModal(
    '账户中心',
    `
      <div class="account-tabs">
        <button class="account-tab active" onclick="switchAccountTab('info')">账户信息</button>
        <button class="account-tab" onclick="switchAccountTab('security')">安全设置</button>
        <button class="account-tab" onclick="switchAccountTab('session')">会话管理</button>
      </div>

      <!-- 选项卡1：账户信息 -->
      <div class="account-panel" id="accountPanelInfo" style="display:block">
        <div class="account-info">
          <div class="account-avatar">AD</div>
          <div class="account-detail">
            <p><strong>用户名：</strong><span id="accDispUser">${esc(username)}</span></p>
            <p><strong>角色：</strong><span class="tag tag-orange">用户</span></p>
            <p><strong>最后登录：</strong><span style="color:var(--gray-500)">${lastLogin ? formatDate(lastLogin) : '首次登录'}</span></p>
          </div>
        </div>
        <hr style="margin:16px 0;border-color:var(--border)">
        <h4 style="margin-bottom:12px">修改用户名</h4>
        <div class="form-group">
          <label>新用户名</label>
          <input type="text" id="accNewUser" placeholder="请输入新的用户名（至少2个字符）" value="${esc(username)}">
        </div>
        <div class="form-group">
          <label>当前密码</label>
          <input type="password" id="accPwdForUser" placeholder="请输入当前密码以确认">
        </div>
        <button class="btn btn-primary btn-block" onclick="changeUsername()" style="margin-top:8px">更新用户名</button>
      </div>

      <!-- 选项卡2：安全设置 -->
      <div class="account-panel" id="accountPanelSecurity" style="display:none">
        <h4 style="margin-bottom:12px">修改登录密码</h4>
        <div class="form-group">
          <label>旧密码</label>
          <input type="password" id="accOldPwd" placeholder="请输入旧密码">
        </div>
        <div class="form-group">
          <label>新密码</label>
          <input type="password" id="accNewPwd" placeholder="请输入新密码（不少于6位）">
        </div>
        <div class="form-group">
          <label>确认新密码</label>
          <input type="password" id="accNewPwd2" placeholder="请再次输入新密码">
        </div>
        <button class="btn btn-primary btn-block" onclick="changePassword()" style="margin-top:8px">修改密码</button>
      </div>

      <!-- 选项卡3：会话管理 -->
      <div class="account-panel" id="accountPanelSession" style="display:none">
        <div id="sessionInfoArea">
          <div style="text-align:center;padding:20px;color:var(--gray-500)">加载中...</div>
        </div>
      </div>
    `,
    `<button class="btn" onclick="closeModal()">关闭</button>`
  )
  // 异步加载会话信息
  loadSessionInfo()
}

window.switchAccountTab = function(tab) {
  $$('.account-tab').forEach(t => t.classList.remove('active'))
  $$('.account-panel').forEach(p => p.style.display = 'none')
  const tabMap = { info: 0, security: 1, session: 2 }
  $$('.account-tab')[tabMap[tab]].classList.add('active')
  const panelMap = { info: 'accountPanelInfo', security: 'accountPanelSecurity', session: 'accountPanelSession' }
  $('#' + panelMap[tab]).style.display = 'block'
  if (tab === 'session') loadSessionInfo()
}

async function loadSessionInfo() {
  const area = $('#sessionInfoArea')
  if (!area) return
  try {
    const res = await fetch(API_BASE + '/admin/session-info', {
      headers: { 'Authorization': 'Bearer ' + getToken() }
    })
    const json = await res.json()
    if (json.code === 200) {
      const d = json.data
      area.innerHTML = `
        <div class="session-card">
          <h4 style="margin-bottom:12px">当前会话</h4>
          <table class="info-table">
            <tr><td class="info-label">登录时间</td><td>${d.currentSession.loginAt ? formatDate(d.currentSession.loginAt) : '-'}</td></tr>
            <tr><td class="info-label">过期时间</td><td>${d.currentSession.expiresAt ? formatDate(d.currentSession.expiresAt) : '-'}</td></tr>
            <tr><td class="info-label">剩余有效</td><td><span class="tag tag-green">约 ${d.currentSession.remainingMinutes} 分钟</span></td></tr>
            <tr><td class="info-label">活跃会话数</td><td><strong>${d.activeSessionCount}</strong> 个</td></tr>
          </table>
        </div>
        <hr style="margin:16px 0;border-color:var(--border)">
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-sm" onclick="loadSessionInfo()">刷新</button>
          <button class="btn btn-sm btn-danger" onclick="logoutAllSessions()">踢掉其他设备</button>
        </div>
      `
    }
  } catch (err) {
    area.innerHTML = '<div style="text-align:center;padding:20px;color:var(--danger)">加载失败</div>'
  }
}

window.changeUsername = async function() {
  const newUsername = $('#accNewUser').value.trim()
  const password = $('#accPwdForUser').value
  if (!newUsername || newUsername.length < 2) return showToast('用户名不能少于2个字符', 'error')
  if (!password) return showToast('请输入当前密码以确认', 'error')

  showLoading()
  try {
    const res = await fetch(API_BASE + '/admin/change-username', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() },
      body: JSON.stringify({ newUsername, password })
    })
    const json = await res.json()
    if (json.code === 200) {
      setAdminUser(newUsername)
      updateTopbarUser()
      showToast('用户名已更新为：' + newUsername)
      closeModal()
    } else {
      showToast(json.msg || '修改失败', 'error')
    }
  } catch (err) {
    showToast('修改失败：' + err.message, 'error')
  } finally { hideLoading() }
}

window.changePassword = async function() {
  const oldPassword = $('#accOldPwd').value
  const newPassword = $('#accNewPwd').value
  const newPassword2 = $('#accNewPwd2').value

  if (!oldPassword) return showToast('请输入旧密码', 'error')
  if (!newPassword) return showToast('请输入新密码', 'error')
  if (newPassword.length < 6) return showToast('新密码不能少于6位', 'error')
  if (newPassword !== newPassword2) return showToast('两次输入的新密码不一致', 'error')

  showLoading()
  try {
    const res = await fetch(API_BASE + '/admin/change-password', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() },
      body: JSON.stringify({ oldPassword, newPassword })
    })
    const json = await res.json()
    if (json.code === 200) {
      showToast('密码修改成功，请牢记新密码')
      closeModal()
    } else {
      showToast(json.msg || '修改失败', 'error')
    }
  } catch (err) {
    showToast('修改失败：' + err.message, 'error')
  } finally { hideLoading() }
}

window.logoutAllSessions = async function() {
  showConfirm('踢掉其他设备', '确定要将该账号在其他设备上的登录全部下线吗？当前设备不受影响。', async () => {
    showLoading()
    try {
      const res = await fetch(API_BASE + '/admin/logout-all', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + getToken() }
      })
      const json = await res.json()
      if (json.code === 200) {
        showToast(json.msg)
        loadSessionInfo()
      } else {
        showToast(json.msg || '操作失败', 'error')
      }
    } catch (err) {
      showToast('操作失败：' + err.message, 'error')
    } finally { hideLoading() }
  })
}

// ===================== 侧边栏 =====================
window.toggleSidebar = function() {
  $('#sidebar').classList.toggle('collapsed')
}

// ===================== 路由 =====================
// 预声明确保维护商渲染函数在 routes 创建时可用（实际实现在文件末尾维护商管理区块）
function renderVendors() {}

function renderAccount() {
  const username = getAdminUser()
  const lastLogin = getLastLogin()

  $('#contentArea').innerHTML = `
    <div class="account-page">
      <div class="account-tabs" style="margin-top:0">
        <button class="account-tab active" onclick="switchAccountTab('info')">账户信息</button>
        <button class="account-tab" onclick="switchAccountTab('security')">安全设置</button>
        <button class="account-tab" onclick="switchAccountTab('session')">会话管理</button>
      </div>

      <!-- 标签1：账户信息 -->
      <div class="account-panel" id="accountPanelInfo" style="display:block">
        <div class="account-card-row">
          <div class="account-card">
            <div class="account-card-header">
              <span class="account-card-icon">👤</span>
              <span class="account-card-title">用户基本信息</span>
            </div>
            <div class="account-profile">
              <div class="account-avatar-lg">AD</div>
              <div class="account-meta">
                <div class="account-meta-row">
                  <span class="account-meta-label">用户名</span>
                  <span class="account-meta-value" id="accDispUser">${esc(username)}</span>
                </div>
                <div class="account-meta-row">
                  <span class="account-meta-label">角色</span>
                  <span class="account-badge">用户</span>
                </div>
                <div class="account-meta-row">
                  <span class="account-meta-label">最后登录</span>
                  <span class="account-meta-value text-muted">${lastLogin ? formatDate(lastLogin) : '首次登录'}</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="account-card">
          <div class="account-card-header">
            <span class="account-card-icon">✏️</span>
            <span class="account-card-title">修改用户名</span>
          </div>
          <div class="account-form">
            <div class="account-form-group">
              <label class="account-form-label">新用户名</label>
              <input type="text" id="accNewUser" class="account-form-input" placeholder="请输入新的用户名（至少2个字符）" value="${esc(username)}">
            </div>
            <div class="account-form-group">
              <label class="account-form-label">当前密码 <span class="account-form-tip">输入当前密码以确认身份</span></label>
              <input type="password" id="accPwdForUser" class="account-form-input" placeholder="请输入当前密码">
            </div>
            <div class="account-form-actions">
              <button class="btn btn-primary account-btn-primary" onclick="changeUsername()">更新用户名</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 标签2：安全设置 -->
      <div class="account-panel" id="accountPanelSecurity" style="display:none">
        <div class="account-card">
          <div class="account-card-header">
            <span class="account-card-icon">🔐</span>
            <span class="account-card-title">修改登录密码</span>
          </div>
          <div class="account-form">
            <div class="account-form-group">
              <label class="account-form-label">旧密码</label>
              <input type="password" id="accOldPwd" class="account-form-input" placeholder="请输入旧密码">
            </div>
            <div class="account-form-group">
              <label class="account-form-label">新密码</label>
              <input type="password" id="accNewPwd" class="account-form-input" placeholder="请输入新密码（不少于6位）">
            </div>
            <div class="account-form-group">
              <label class="account-form-label">确认新密码</label>
              <input type="password" id="accNewPwd2" class="account-form-input" placeholder="请再次输入新密码">
            </div>
            <div class="account-form-actions">
              <button class="btn btn-primary account-btn-primary" onclick="changePassword()">修改密码</button>
            </div>
          </div>
        </div>
      </div>

      <!-- 标签3：会话管理 -->
      <div class="account-panel" id="accountPanelSession" style="display:none">
        <div class="account-card">
          <div class="account-card-header">
            <span class="account-card-icon">🌐</span>
            <span class="account-card-title">当前会话</span>
          </div>
          <div id="sessionInfoArea" style="padding:8px 0">
            <div style="text-align:center;padding:32px;color:var(--gray-500)">加载中...</div>
          </div>
        </div>
      </div>
    </div>
  `
  loadSessionInfo()
}

const routes = {
  dashboard: { title: '首页', render: renderDashboard },
  customers: { title: '客户管理', render: renderCustomers },
  orders: { title: '工单管理', render: renderOrders },
  messages: { title: '消息通知', render: renderMessages },
  statistics: { title: '数据统计', render: renderStatistics },
  users: { title: '用户管理', render: renderUsers },
  vendors: { title: '维护商管理', render: renderVendors },
  logs: { title: '操作日志', render: renderLogs },
  account: { title: '账号设置', render: renderAccount }
}

function navigate() {
  const hash = location.hash.replace('#', '') || 'dashboard'
  const route = routes[hash] || routes.dashboard

  // 更新面包屑
  $('#pageTitle').textContent = route.title

  // 更新导航active
  $$('.admin-menu-item').forEach(el => el.classList.remove('active'))
  const navItem = document.querySelector(`[data-page="${hash}"]`)
  if (navItem) navItem.classList.add('active')

  // 渲染视图
  route.render()
}

// 监听hash变化
window.addEventListener('hashchange', navigate)

// 点击侧边栏导航
document.querySelector('.admin-menu').addEventListener('click', e => {
  const navItem = e.target.closest('.admin-menu-item')
  if (navItem) {
    const nav = navItem.dataset.page
    location.hash = nav
  }
})

// ===================== API 封装 =====================
const api = {
  // 统计
  getStatistics: () => request('/statistics/dashboard'),
  // 客户
  getCustomers: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('/customers/list?' + qs)
  },
  getCustomerDetail: (id) => request('/customers/detail/' + id),
  createCustomer: (data) => request('/customers/create', 'POST', data),
  updateCustomer: (id, data) => request('/customers/update/' + id, 'PUT', data),
  deleteCustomer: (id) => request('/customers/delete/' + id, 'DELETE'),
  batchDeleteCustomers: (ids) => request('/customers/batch-delete', 'POST', { ids }),
  // 工单
  getOrders: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('/orders/list?' + qs)
  },
  getOrderDetail: (id) => request('/orders/detail/' + id),
  createOrder: (data) => request('/orders/create', 'POST', data),
  updateOrder: (id, data) => request('/orders/update/' + id, 'PUT', data),
  updateOrderStatus: (id, status) => request('/orders/status/' + id, 'PUT', { status }),
  addOrderRecord: (data) => request('/orders/record/add', 'POST', data),
  deleteOrder: (id) => request('/orders/delete/' + id, 'DELETE'),
  batchDeleteOrders: (ids) => request('/orders/batch-delete', 'POST', { ids }),
  // 消息
  getMessages: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('/messages/list?' + qs)
  },
  markRead: (id) => request('/messages/read/' + id, 'PUT'),
  markAllRead: (recipient) => request('/messages/read-all', 'PUT', { recipient }),
  sendMessage: (data) => request('/messages/send', 'POST', data),
  // 用户
  getUsers: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('/users/list?' + qs)
  },
  getUserDetail: (id) => request('/users/detail/' + id),
  createUser: (data) => request('/users/create', 'POST', data),
  updateUser: (id, data) => request('/users/update/' + id, 'PUT', data),
  deleteUser: (id) => request('/users/delete/' + id, 'DELETE'),
  batchDeleteUsers: (ids) => request('/users/batch-delete', 'POST', { ids }),
  // 维护商
  getVendors: (params = {}) => {
    const qs = new URLSearchParams(params).toString()
    return request('/vendors/list?' + qs)
  },
  getVendorDetail: (id) => request('/vendors/detail/' + id),
  createVendor: (data) => request('/vendors/create', 'POST', data),
  updateVendor: (id, data) => request('/vendors/update/' + id, 'PUT', data),
  deleteVendor: (id) => request('/vendors/delete/' + id, 'DELETE'),
  batchDeleteVendors: (ids) => request('/vendors/batch-delete', 'POST', { ids })
}

// ===================== 仪表盘 =====================
async function renderDashboard() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'

  try {
    const stats = await api.getStatistics()
    const ordersRes = await api.getOrders({ pageSize: 10 })
    const { data: statsData } = stats
    const recentOrders = ordersRes.data.list || []

    const rate = statsData.total > 0
      ? Math.round((statsData.completed / statsData.total) * 100) : 0

    area.innerHTML = `
      <div class="page-sticky-top">
        <div class="admin-stats-grid">
          <div class="admin-stat-card stat-card--alert">
            <div class="label">待处理工单</div>
            <div class="value">${statsData.pending}</div>
            <div class="trend">需要及时响应处理</div>
          </div>
          <div class="admin-stat-card">
            <div class="label">处理中</div>
            <div class="value">${statsData.processing}</div>
            <div class="trend">正在推进中</div>
          </div>
          <div class="admin-stat-card">
            <div class="label">已完成 <span style="font-size:11px;color:var(--gray-500);margin-left:4px">完成率 ${rate}%</span></div>
            <div class="value">${statsData.completed}</div>
            <div class="trend">本月完成 ${statsData.monthCompleted} 单</div>
          </div>
          <div class="admin-stat-card">
            <div class="label">工单总数</div>
            <div class="value">${statsData.total}</div>
            <div class="trend">跟进记录 ${statsData.totalRecords} 条</div>
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:8px;margin:0 0 8px 2px;font-size:12px;font-weight:600;color:var(--gray-400)">
          💵 金额汇总
          <div style="flex:1;height:1px;background:var(--gray-200)"></div>
        </div>
        <div class="admin-stats-grid">
          <div class="admin-stat-card stat-card--done">
            <div class="label">本月收入</div>
            <div class="value">¥${(statsData.completedAmount || 0).toLocaleString()}</div>
            <div class="trend">已完成工单收入</div>
          </div>
          <div class="admin-stat-card stat-card--alert">
            <div class="label">待收款</div>
            <div class="value">¥${(statsData.pendingAmount || 0).toLocaleString()}</div>
            <div class="trend">未完成工单金额</div>
          </div>
          <div class="admin-stat-card">
            <div class="label">总金额</div>
            <div class="value">¥${(statsData.totalAmount || 0).toLocaleString()}</div>
            <div class="trend">全部工单费用汇总</div>
          </div>
        </div>
      </div>

      <div class="admin-scroll-content">
        <div class="admin-table-card">
          <div class="admin-table-toolbar">
            <span class="title">最近工单</span>
          <button class="btn btn-sm" onclick="location.hash='orders'">查看全部</button>
        </div>
        <div class="admin-table-wrap">
          <table class="admin-table">
              <thead>
                <tr>
                  <th>工单标题</th>
                  <th>客户</th>
                  <th>类型</th>
                  <th>状态</th>
                  <th>优先级</th>
                  <th>负责人</th>
                  <th>创建时间</th>
                </tr>
              </thead>
              <tbody>
                ${recentOrders.length === 0
                  ? '<tr><td colspan="7"><div class="empty-state"><p>暂无工单数据</p></div></td></tr>'
                  : recentOrders.map(o => `
                    <tr>
                      <td><a href="javascript:void(0)" onclick="location.hash='orders'" style="color:var(--primary)">${esc(o.title)}</a></td>
                      <td>${esc(o.customer_name)}</td>
                      <td>${esc(o.type)}</td>
                      <td>${statusTag(o.status)}</td>
                      <td>${priorityTag(o.priority)}</td>
                      <td>${esc(o.assigned_to)}</td>
                      <td>${formatDate(o.created_at)}</td>
                    </tr>`).join('')
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `
  } catch (err) {
    area.innerHTML = '<div class="empty-state"><p>加载失败: ' + err.message + '</p></div>'
  }
}

// ===================== 客户管理 =====================
let customerState = { page: 1, pageSize: 15, keyword: '', startDate: '', endDate: '', total: 0, list: [], selectedIds: [], batchMode: false }

async function renderCustomers() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'
  customerState.page = 1
  customerState.selectedIds = []
  customerState.batchMode = false
  await loadCustomers()
}

async function loadCustomers() {
  const s = customerState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.startDate) params.startDate = s.startDate
    if (s.endDate) params.endDate = s.endDate
    const res = await api.getCustomers(params)
    s.list = res.data.list || []
    s.total = res.data.total || 0
    renderCustomerView()
  } catch (err) {
    $('#contentArea').innerHTML = '<div class="empty-state"><p>加载失败</p></div>'
  }
}

function renderCustomerView() {
  const s = customerState
  const totalPages = Math.ceil(s.total / s.pageSize) || 1
  const hasFilter = s.keyword || s.startDate || s.endDate

  $('#contentArea').innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">客户列表 (${s.total})</span>
        <div class="btn-group">
          <button class="btn btn-sm btn-success" onclick="exportCustomers()" title="导出当前筛选结果为Excel">导出Excel</button>
          <button class="btn btn-primary btn-sm" onclick="showCustomerForm()">+ 新增客户</button>
        </div>
      </div>
      <div style="padding:0 0 8px 0">
        <div class="filter-bar">
          <input type="text" id="customerKeyword" placeholder="搜索客户名称/计费ID/审计ID/公司/电话..." value="${escAttr(s.keyword)}"
            oninput="if(this.value===''&&customerState.keyword)customerSearch()"
            onkeydown="if(event.key==='Enter')customerSearch()">
          <input type="date" id="customerStartDate" value="${s.startDate}" onchange="customerSearch()" title="开始日期" style="max-width:150px">
          <span style="color:var(--gray-500);font-size:13px">至</span>
          <input type="date" id="customerEndDate" value="${s.endDate}" onchange="customerSearch()" title="结束日期" style="max-width:150px">
          <button class="btn btn-sm" onclick="customerSearch()">搜索</button>
          ${hasFilter ? '<button class="btn btn-sm" onclick="customerClearSearch()">清除筛选</button>' : ''}
          ${s.batchMode
            ? `<button class="btn btn-sm" onclick="customerToggleBatchMode()" style="margin-left:auto">取消</button>
               <button class="btn btn-sm btn-danger" onclick="batchDeleteCustomers()" ${s.selectedIds.length === 0 ? 'disabled' : ''}>
                 🗑 确认删除${s.selectedIds.length > 0 ? ' (' + s.selectedIds.length + ')' : ''}
               </button>`
            : `<button class="btn btn-sm btn-danger" onclick="customerToggleBatchMode()" style="margin-left:auto">
                 🗑 批量删除
               </button>`
          }
        </div>
      </div>
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card">
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                ${s.batchMode ? '<th style="width:60px"><input type="checkbox" onchange="customerToggleSelectAll(event)"> 全选</th>' : ''}
                <th>ID</th><th>计费ID</th><th>审计ID</th><th>客户名称</th><th>联系人</th><th>联系电话</th><th>公司名称</th>
                <th>维护商</th><th>地址</th><th>创建人</th><th>创建时间</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${s.list.length === 0
                ? `<tr><td colspan="${s.batchMode ? '13' : '12'}"><div class="empty-state"><p>暂无客户数据</p></div></td></tr>`
                : s.list.map((c, i) => `
                  <tr>
                    ${s.batchMode ? `<td><input type="checkbox" value="${c.id}" ${s.selectedIds.includes(c.id) ? 'checked' : ''} onchange="customerToggleSelect(${c.id}, this.checked)"></td>` : ''}
                    <td>${s.pageSize * (s.page - 1) + i + 1}</td>
                    <td>${esc(c.billing_id || '-')}</td>
                    <td>${esc(c.audit_id || '-')}</td>
                    <td><strong>${esc(c.name)}</strong></td>
                    <td>${esc(c.contact_name || '-')}</td>
                    <td>${esc(c.phone)}</td>
                    <td>${esc(c.company)}</td>
                    <td>${esc(c.vendor_name || '-')}</td>
                    <td>${esc(c.address)}</td>
                    <td>${esc(c.created_by)}</td>
                    <td>${formatDate(c.created_at)}</td>
                    <td>
                      <div class="btn-group">
                        <button class="btn btn-sm" onclick="showCustomerForm(${c.id})">编辑</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteCustomer(${c.id},'${escAttr(c.name)}')">删除</button>
                      </div>
                    </td>
                  </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
        <div class="admin-pagination">
          <span class="info">共 ${s.total} 条，第 ${s.page}/${totalPages} 页</span>
          <button class="btn btn-sm" ${s.page <= 1 ? 'disabled' : ''} onclick="customerGoPage(${s.page - 1})">上一页</button>
          <button class="btn btn-sm" ${s.page >= totalPages ? 'disabled' : ''} onclick="customerGoPage(${s.page + 1})">下一页</button>
        </div>
    </div>
    </div>
  `
}

window.customerSearch = function() {
  customerState.keyword = ($('#customerKeyword')?.value || '').trim()
  customerState.startDate = ($('#customerStartDate')?.value || '').trim()
  customerState.endDate = ($('#customerEndDate')?.value || '').trim()
  customerState.page = 1
  customerState.selectedIds = []
  customerState.batchMode = false
  loadCustomers()
}

window.customerClearSearch = function() {
  customerState.keyword = ''
  customerState.startDate = ''
  customerState.endDate = ''
  customerState.page = 1
  customerState.selectedIds = []
  customerState.batchMode = false
  loadCustomers()
}

window.exportCustomers = async function() {
  const s = customerState
  const params = {}
  if (s.keyword) params.keyword = s.keyword
  if (s.startDate) params.startDate = s.startDate
  if (s.endDate) params.endDate = s.endDate

  const hasFilter = s.keyword || s.startDate || s.endDate
  const tip = hasFilter ? '将导出当前筛选条件下的客户数据' : '将导出全部客户数据'

  showConfirm('导出Excel', tip + '，确认导出？', async () => {
    showLoading()
    try {
      const res = await fetch(API_BASE + '/export/customers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() },
        body: JSON.stringify(params)
      })
      const json = await res.json()
      if (json.code === 200) {
        const a = document.createElement('a')
        a.href = json.data.url
        a.download = json.data.filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        showToast('导出成功：' + json.data.filename)
      } else {
        showToast(json.msg || '导出失败', 'error')
      }
    } catch (err) {
      showToast('导出失败：' + err.message, 'error')
    } finally { hideLoading() }
  })
}

window.customerGoPage = function(page) {
  customerState.page = page
  loadCustomers()
}

window.showCustomerForm = async function(id) {
  const isEdit = !!id
  let formData = { billingId: '', auditId: '', name: '', contactName: '', phone: '', company: '', address: '', vendorName: '' }

  if (isEdit) {
    try {
      const res = await api.getCustomerDetail(id)
      const c = res.data.customer
      formData = {
        billingId: c.billing_id || '', auditId: c.audit_id || '',
        name: c.name, contactName: c.contact_name || '',
        phone: c.phone, company: c.company, address: c.address,
        vendorName: c.vendor_name || ''
      }
    } catch (err) { return }
  }

  showModal(
    isEdit ? '编辑客户' : '新增客户',
    `
      <div class="form-row">
        <div class="form-group">
          <label>计费ID <span style="color:red">*</span></label>
          <input type="text" id="cBillingId" value="${escAttr(formData.billingId)}" placeholder="请输入计费ID">
        </div>
        <div class="form-group">
          <label>审计ID</label>
          <input type="text" id="cAuditId" value="${escAttr(formData.auditId)}" placeholder="请输入审计ID">
        </div>
        <div class="form-group">
          <label>客户名称 <span style="color:red">*</span></label>
          <input type="text" id="cName" value="${escAttr(formData.name)}" placeholder="请输入客户名称">
        </div>
        <div class="form-group">
          <label>联系人 <span style="color:red">*</span></label>
          <input type="text" id="cContactName" value="${escAttr(formData.contactName)}" placeholder="请输入联系人姓名">
        </div>
        <div class="form-group">
          <label>联系电话 <span style="color:red">*</span></label>
          <input type="text" id="cPhone" value="${escAttr(formData.phone)}" placeholder="请输入联系电话">
        </div>
        <div class="form-group">
          <label>公司名称</label>
          <input type="text" id="cCompany" value="${escAttr(formData.company)}" placeholder="请输入公司名称">
        </div>
        <div class="form-group">
          <label>地址</label>
          <input type="text" id="cAddress" value="${escAttr(formData.address)}" placeholder="请输入地址">
        </div>
        <div class="form-group">
          <label>维护商 <span style="color:red">*</span></label>
          <input type="text" id="cVendorName" value="${escAttr(formData.vendorName)}" placeholder="请输入维护商名称">
        </div>
      </div>
    `,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" onclick="saveCustomer(${isEdit ? id : 0})">保存</button>`
  )
}

window.saveCustomer = async function(id) {
  const billingId = $('#cBillingId').value.trim()
  const name = $('#cName').value.trim()
  const contactName = $('#cContactName').value.trim()
  const phone = $('#cPhone').value.trim()
  const vendorName = $('#cVendorName').value.trim()
  if (!billingId) return showToast('请输入计费ID', 'error')
  if (!name) return showToast('请输入客户名称', 'error')
  if (!contactName) return showToast('请输入联系人', 'error')
  if (!phone) return showToast('请输入联系电话', 'error')
  if (!vendorName) return showToast('请输入维护商', 'error')

  const data = {
    billing_id: billingId,
    audit_id: $('#cAuditId').value.trim(),
    name,
    contact_name: contactName,
    phone,
    company: $('#cCompany').value.trim(),
    address: $('#cAddress').value.trim(),
    vendor_name: vendorName
  }

  showLoading()
  try {
    if (id) {
      await api.updateCustomer(id, data)
      showToast('修改成功')
    } else {
      data.createdBy = 'admin'
      await api.createCustomer(data)
      showToast('创建成功')
    }
    closeModal()
    loadCustomers()
  } catch (err) {} finally { hideLoading() }
}

window.deleteCustomer = function(id, name) {
  showConfirm('删除客户', `确定要删除客户「${name}」吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      await api.deleteCustomer(id)
      showToast('删除成功')
      customerState.selectedIds = customerState.selectedIds.filter(x => x !== id)
      loadCustomers()
    } catch (err) {} finally { hideLoading() }
  })
}

window.customerToggleSelectAll = function(e) {
  customerState.selectedIds = e.target.checked ? customerState.list.map(c => c.id) : []
  renderCustomerView()
}

window.customerToggleSelect = function(id, checked) {
  if (checked) {
    if (!customerState.selectedIds.includes(id)) customerState.selectedIds.push(id)
  } else {
    customerState.selectedIds = customerState.selectedIds.filter(x => x !== id)
  }
  renderCustomerView()
}

window.customerToggleBatchMode = function() {
  customerState.batchMode = !customerState.batchMode
  if (!customerState.batchMode) {
    customerState.selectedIds = []
  }
  renderCustomerView()
}

window.batchDeleteCustomers = function() {
  const ids = customerState.selectedIds
  if (ids.length === 0) { showToast('请先勾选要删除的客户'); return }
  showConfirm('批量删除客户', `确定要删除选中的 ${ids.length} 个客户吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      const res = await api.batchDeleteCustomers(ids)
      showToast(res.msg || '删除成功')
      customerState.selectedIds = []
      loadCustomers()
    } catch (err) { showToast(err.msg || '删除失败') } finally { hideLoading() }
  })
}

// ===================== 工单管理 =====================
let orderState = { page: 1, pageSize: 15, keyword: '', status: '', type: '', priority: '', startDate: '', endDate: '', total: 0, list: [], selectedIds: [], batchMode: false }

async function renderOrders() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'
  orderState.page = 1
  orderState.selectedIds = []
  orderState.batchMode = false
  await loadOrders()
}

async function loadOrders() {
  const s = orderState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.status) params.status = s.status
    if (s.type) params.type = s.type
    if (s.priority) params.priority = s.priority
    if (s.startDate) params.startDate = s.startDate
    if (s.endDate) params.endDate = s.endDate
    const res = await api.getOrders(params)
    s.list = res.data.list || []
    s.total = s.list.length
    renderOrderView()
  } catch (err) {
    $('#contentArea').innerHTML = '<div class="empty-state"><p>加载失败</p></div>'
  }
}

function renderOrderView() {
  const s = orderState
  const totalPages = Math.ceil(s.total / s.pageSize) || 1
  const hasFilter = s.keyword || s.status || s.type || s.priority || s.startDate || s.endDate

  $('#contentArea').innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">工单列表 (${s.total})</span>
        <div class="btn-group">
          <button class="btn btn-sm btn-success" onclick="exportOrders()" title="导出当前筛选结果为Excel">导出Excel</button>
          <button class="btn btn-primary btn-sm" onclick="showOrderForm()">+ 新建工单</button>
        </div>
      </div>
      <div style="padding:0 0 8px 0">
        <div class="filter-bar">
          <input type="text" id="orderKeyword" placeholder="搜索工单标题/客户..." value="${escAttr(s.keyword)}"
            oninput="if(this.value===''&&orderState.keyword)orderSearch()"
            onkeydown="if(event.key==='Enter')orderSearch()">
          <select id="orderStatusFilter" onchange="orderSearch()">
            <option value="">全部状态</option>
            <option value="pending" ${s.status === 'pending' ? 'selected' : ''}>待处理</option>
            <option value="processing" ${s.status === 'processing' ? 'selected' : ''}>处理中</option>
            <option value="completed" ${s.status === 'completed' ? 'selected' : ''}>已完成</option>
            <option value="cancelled" ${s.status === 'cancelled' ? 'selected' : ''}>已取消</option>
          </select>
          <select id="orderTypeFilter" onchange="orderSearch()">
            <option value="">全部类型</option>
            <option value="维修" ${s.type === '维修' ? 'selected' : ''}>维修</option>
            <option value="安装" ${s.type === '安装' ? 'selected' : ''}>安装</option>
            <option value="保养" ${s.type === '保养' ? 'selected' : ''}>保养</option>
            <option value="检测" ${s.type === '检测' ? 'selected' : ''}>检测</option>
            <option value="其他" ${s.type === '其他' ? 'selected' : ''}>其他</option>
          </select>
          <select id="orderPriorityFilter" onchange="orderSearch()">
            <option value="">全部优先级</option>
            <option value="high" ${s.priority === 'high' ? 'selected' : ''}>高</option>
            <option value="medium" ${s.priority === 'medium' ? 'selected' : ''}>中</option>
            <option value="low" ${s.priority === 'low' ? 'selected' : ''}>低</option>
          </select>
          <input type="date" id="orderStartDate" value="${s.startDate}" onchange="orderSearch()" title="开始日期" style="max-width:150px">
          <span style="color:var(--gray-500);font-size:13px">至</span>
          <input type="date" id="orderEndDate" value="${s.endDate}" onchange="orderSearch()" title="结束日期" style="max-width:150px">
          <button class="btn btn-sm" onclick="orderSearch()">搜索</button>
          ${hasFilter ? '<button class="btn btn-sm" onclick="orderClearSearch()">清除筛选</button>' : ''}
          ${s.batchMode
            ? `<button class="btn btn-sm" onclick="orderToggleBatchMode()" style="margin-left:auto">取消</button>
               <button class="btn btn-sm btn-danger" onclick="batchDeleteOrders()" ${s.selectedIds.length === 0 ? 'disabled' : ''}>
                 🗑 确认删除${s.selectedIds.length > 0 ? ' (' + s.selectedIds.length + ')' : ''}
               </button>`
            : `<button class="btn btn-sm btn-danger" onclick="orderToggleBatchMode()" style="margin-left:auto">
                 🗑 批量删除
               </button>`
          }
        </div>
      </div>
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card">
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                ${s.batchMode ? '<th style="width:60px"><input type="checkbox" onchange="orderToggleSelectAll(event)"> 全选</th>' : ''}
                <th>ID</th><th>工单标题</th><th>客户</th><th>类型</th>
                <th>费用</th><th>维护商</th><th>状态</th><th>优先级</th>
                <th>负责人</th><th>创建人</th><th>创建时间</th><th>操作</th>
              </tr>
            </thead>
            <tbody>
              ${s.list.length === 0
                ? `<tr><td colspan="${s.batchMode ? '13' : '12'}"><div class="empty-state"><p>暂无工单数据</p></div></td></tr>`
                : s.list.map((o, i) => `
                  <tr>
                    ${s.batchMode ? `<td><input type="checkbox" value="${o.id}" ${s.selectedIds.includes(o.id) ? 'checked' : ''} onchange="orderToggleSelect(${o.id}, this.checked)"></td>` : ''}
                    <td>${s.pageSize * (s.page - 1) + i + 1}</td>
                    <td><strong>${esc(o.title)}</strong></td>
                    <td>${esc(o.customer_name)}</td>
                    <td>${esc(o.type)}</td>
                    <td>${o.cost != null ? '¥' + o.cost : '-'}</td>
                    <td>${esc(o.vendor_name || '-')}</td>
                    <td>${statusTag(o.status)}</td>
                    <td>${priorityTag(o.priority)}</td>
                    <td>${esc(o.assigned_to)}</td>
                    <td>${esc(o.created_by)}</td>
                    <td>${formatDate(o.created_at)}</td>
                    <td>
                      <div class="btn-group">
                        <button class="btn btn-sm" onclick="showOrderDetail(${o.id})">详情</button>
                        <button class="btn btn-sm" onclick="showOrderForm(${o.id})">编辑</button>
                        <button class="btn btn-sm btn-danger" onclick="deleteOrder(${o.id},'${escAttr(o.title)}')">删除</button>
                      </div>
                    </td>
                  </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
        <div class="admin-pagination">
          <span class="info">共 ${s.total} 条，第 ${s.page}/${totalPages} 页</span>
          <button class="btn btn-sm" ${s.page <= 1 ? 'disabled' : ''} onclick="orderGoPage(${s.page - 1})">上一页</button>
          <button class="btn btn-sm" ${s.page >= totalPages ? 'disabled' : ''} onclick="orderGoPage(${s.page + 1})">下一页</button>
        </div>
    </div>
    </div>
  `
}

window.orderSearch = function() {
  orderState.keyword = ($('#orderKeyword')?.value || '').trim()
  orderState.status = $('#orderStatusFilter')?.value || ''
  orderState.type = $('#orderTypeFilter')?.value || ''
  orderState.priority = $('#orderPriorityFilter')?.value || ''
  orderState.startDate = ($('#orderStartDate')?.value || '').trim()
  orderState.endDate = ($('#orderEndDate')?.value || '').trim()
  orderState.page = 1
  orderState.selectedIds = []
  orderState.batchMode = false
  loadOrders()
}

window.orderClearSearch = function() {
  orderState.keyword = ''
  orderState.status = ''
  orderState.type = ''
  orderState.priority = ''
  orderState.startDate = ''
  orderState.endDate = ''
  orderState.page = 1
  orderState.selectedIds = []
  orderState.batchMode = false
  loadOrders()
}

window.exportOrders = async function() {
  const s = orderState
  const params = {}
  if (s.keyword) params.keyword = s.keyword
  if (s.status) params.status = s.status
  if (s.type) params.type = s.type
  if (s.priority) params.priority = s.priority
  if (s.startDate) params.startDate = s.startDate
  if (s.endDate) params.endDate = s.endDate

  const hasFilter = s.keyword || s.status || s.type || s.priority || s.startDate || s.endDate
  const tip = hasFilter ? '将导出当前筛选条件下的工单数据' : '将导出全部工单数据'

  showConfirm('导出Excel', tip + '，确认导出？', async () => {
    showLoading()
    try {
      const res = await fetch(API_BASE + '/export/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() },
        body: JSON.stringify(params)
      })
      const json = await res.json()
      if (json.code === 200) {
        // 触发浏览器下载
        const a = document.createElement('a')
        a.href = json.data.url
        a.download = json.data.filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        showToast('导出成功：' + json.data.filename)
      } else {
        showToast(json.msg || '导出失败', 'error')
      }
    } catch (err) {
      showToast('导出失败：' + err.message, 'error')
    } finally {
      hideLoading()
    }
  })
}

window.orderGoPage = function(page) {
  orderState.page = page
  loadOrders()
}

window.showOrderForm = async function(id) {
  const isEdit = !!id
  let formData = {
    title: '', customerId: '', customerName: '', type: '维修',
    priority: 'medium', status: 'pending', assignedTo: 'admin',
    description: '', cost: '', vendorName: ''
  }

  // 获取客户列表用于下拉选择
  let customers = []
  try {
    const res = await api.getCustomers({ pageSize: 1000 })
    customers = res.data.list || []
  } catch (e) {}

  if (isEdit) {
    try {
      const res = await api.getOrderDetail(id)
      const o = res.data.order
      formData = {
        title: o.title, customerId: o.customer_id, customerName: o.customer_name,
        type: o.type, priority: o.priority, status: o.status,
        assignedTo: o.assigned_to, description: o.description || '',
        cost: o.cost || '', vendorName: o.vendor_name || ''
      }
    } catch (err) { return }
  }

  const customerOptions = customers.map(c =>
    `<option value="${c.id}" ${c.id == formData.customerId ? 'selected' : ''}>${esc(c.name)} - ${esc(c.company)}</option>`
  ).join('')

  showModal(
    isEdit ? '编辑工单' : '新建工单',
    `
      <div class="form-row">
        <div class="form-group" style="grid-column:1/-1">
          <label>工单标题 <span style="color:red">*</span></label>
          <input type="text" id="oTitle" value="${escAttr(formData.title)}" placeholder="请输入工单标题">
        </div>
        <div class="form-group">
          <label>客户 <span style="color:red">*</span></label>
          <select id="oCustomerId" onchange="onCustomerSelect(this)">
            <option value="">请选择客户</option>
            ${customerOptions}
          </select>
        </div>
        <div class="form-group">
          <label>工单类型</label>
          <select id="oType">
            <option value="维修" ${formData.type === '维修' ? 'selected' : ''}>维修</option>
            <option value="安装" ${formData.type === '安装' ? 'selected' : ''}>安装</option>
            <option value="咨询" ${formData.type === '咨询' ? 'selected' : ''}>咨询</option>
            <option value="投诉" ${formData.type === '投诉' ? 'selected' : ''}>投诉</option>
            <option value="自定义" ${formData.type === '自定义' ? 'selected' : ''}>自定义</option>
            <option value="其他" ${formData.type === '其他' ? 'selected' : ''}>其他</option>
          </select>
        </div>
        <div class="form-group">
          <label>费用</label>
          <input type="number" id="oCost" value="${escAttr(formData.cost)}" placeholder="请输入费用" step="0.01">
        </div>
        <div class="form-group">
          <label>优先级</label>
          <select id="oPriority">
            <option value="high" ${formData.priority === 'high' ? 'selected' : ''}>高</option>
            <option value="medium" ${formData.priority === 'medium' ? 'selected' : ''}>中</option>
            <option value="low" ${formData.priority === 'low' ? 'selected' : ''}>低</option>
          </select>
        </div>
        <div class="form-group">
          <label>状态</label>
          <select id="oStatus">
            <option value="pending" ${formData.status === 'pending' ? 'selected' : ''}>待处理</option>
            <option value="processing" ${formData.status === 'processing' ? 'selected' : ''}>处理中</option>
            <option value="completed" ${formData.status === 'completed' ? 'selected' : ''}>已完成</option>
            <option value="cancelled" ${formData.status === 'cancelled' ? 'selected' : ''}>已取消</option>
          </select>
        </div>
        <div class="form-group">
          <label>负责人</label>
          <input type="text" id="oAssignedTo" value="${escAttr(formData.assignedTo)}" placeholder="请输入负责人">
        </div>
        <div class="form-group">
          <label>维护商</label>
          <input type="text" id="oVendorName" value="${escAttr(formData.vendorName)}" placeholder="请输入维护商名称">
        </div>
        <div class="form-group" style="grid-column:1/-1">
          <label>工单描述</label>
          <textarea id="oDescription" rows="3" placeholder="请输入工单描述">${esc(formData.description)}</textarea>
        </div>
      </div>
    `,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" onclick="saveOrder(${isEdit ? id : 0})">保存</button>`
  )
}

window.onCustomerSelect = function(sel) {
  const selectedOption = sel.selectedOptions[0]
  // 保存客户名称 (将在 saveOrder 中使用)
  sel.dataset.customerName = selectedOption ? selectedOption.text.split(' - ')[0] : ''
}

window.saveOrder = async function(id) {
  const title = $('#oTitle').value.trim()
  const customerId = parseInt($('#oCustomerId').value)
  if (!title) return showToast('请输入工单标题', 'error')
  if (!customerId) return showToast('请选择客户', 'error')

  const customerSel = $('#oCustomerId')
  const customerName = customerSel.dataset.customerName || customerSel.selectedOptions[0]?.text.split(' - ')[0] || ''

  const data = {
    title,
    customerId,
    customerName,
    type: $('#oType').value,
    priority: $('#oPriority').value,
    status: $('#oStatus').value,
    assignedTo: $('#oAssignedTo').value.trim() || 'admin',
    description: $('#oDescription').value.trim(),
    cost: $('#oCost').value ? parseFloat($('#oCost').value) : null,
    vendorName: $('#oVendorName').value.trim()
  }

  showLoading()
  try {
    if (id) {
      await api.updateOrder(id, data)
      showToast('修改成功')
    } else {
      data.createdBy = 'admin'
      await api.createOrder(data)
      showToast('创建成功')
    }
    closeModal()
    loadOrders()
  } catch (err) {} finally { hideLoading() }
}

window.showOrderDetail = async function(id) {
  try {
    showLoading()
    const res = await api.getOrderDetail(id)
    const { order: o, records } = res.data
    hideLoading()

    showModal(
      '工单详情 #' + o.id,
      `
        <div style="margin-bottom:20px">
          <h3 style="margin-bottom:12px">${esc(o.title)}</h3>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;font-size:13px">
            <div><strong>客户：</strong>${esc(o.customer_name)}</div>
            <div><strong>类型：</strong>${esc(o.type)}</div>
            <div><strong>费用：</strong>${o.cost != null ? '¥' + o.cost : '-'}</div>
            <div><strong>维护商：</strong>${esc(o.vendor_name || '-')}</div>
            <div><strong>状态：</strong>${statusTag(o.status)}</div>
            <div><strong>优先级：</strong>${priorityTag(o.priority)}</div>
            <div><strong>负责人：</strong>${esc(o.assigned_to)}</div>
            <div><strong>创建人：</strong>${esc(o.created_by)}</div>
            <div><strong>创建时间：</strong>${formatDate(o.created_at)}</div>
            <div><strong>更新时间：</strong>${formatDate(o.updated_at)}</div>
          </div>
          ${o.description ? '<div style="margin-top:12px;background:#F9F9F9;padding:12px;font-size:13px"><strong>描述：</strong>' + esc(o.description) + '</div>' : ''}
          ${(() => {
            let orderImgs = []
            if (o.images) {
              try { orderImgs = JSON.parse(o.images) } catch (e) { orderImgs = [] }
            }
            return orderImgs.length > 0
              ? '<div style="margin-top:12px"><strong>工单图片：</strong><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">' +
                orderImgs.map(u => `<img src="${escAttr(u)}" style="width:100px;height:100px;object-fit:cover;border:1px solid var(--border);border-radius:4px;cursor:pointer" onclick="event.stopPropagation();window.open('${escAttr(u)}')" title="点击查看大图">`).join('') +
                '</div></div>'
              : ''
          })()}
        </div>

        <div style="margin-bottom:12px">
          <h4 style="margin-bottom:8px">状态操作</h4>
          <div class="btn-group">
            ${['pending','processing','completed','cancelled'].map(s =>
              `<button class="btn btn-sm ${o.status === s ? 'btn-primary' : ''}"
                onclick="changeOrderStatus(${id},'${s}')">${statusLabel(s)}</button>`
            ).join('')}
          </div>
        </div>

        <div>
          <h4 style="margin-bottom:8px">跟进记录 (${records.length})</h4>
          ${records.length === 0
            ? '<p style="color:#999;font-size:13px">暂无跟进记录</p>'
            : records.map(r => {
              let imgs = []
              if (r.images) {
                try { imgs = JSON.parse(r.images) } catch (e) { imgs = [] }
              }
              const imgHTML = imgs.length > 0
                ? '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:8px">' +
                  imgs.map(u => `<img src="${escAttr(u)}" style="width:80px;height:80px;object-fit:cover;border:1px solid var(--border);cursor:pointer" onclick="event.stopPropagation();window.open('${escAttr(u)}')" title="点击查看大图">`).join('') +
                  '</div>'
                : ''
              return `
              <div style="background:#F9F9F9;padding:10px 12px;margin-bottom:8px;font-size:13px">
                <div style="display:flex;justify-content:space-between;margin-bottom:4px">
                  <strong>${esc(r.created_by)}</strong>
                  <span style="color:#999">${formatDate(r.created_at)}</span>
                </div>
                <div>${esc(r.content)}</div>
                ${imgHTML}
              </div>
            `}).join('')
          }
          <div style="margin-top:10px;display:flex;gap:8px">
            <input type="text" id="recordContent" placeholder="输入跟进内容..." style="flex:1;padding:6px 10px;border:1px solid var(--border);font-size:13px">
            <button class="btn btn-sm btn-primary" onclick="addRecord(${id})">添加</button>
          </div>
        </div>
      `,
      '<button class="btn" onclick="closeModal()">关闭</button>'
    )
  } catch (err) { hideLoading() }
}

window.changeOrderStatus = async function(id, status) {
  showLoading()
  try {
    await api.updateOrderStatus(id, status)
    showToast('状态已更新为: ' + statusLabel(status))
    closeModal()
    // 刷新详情
    showOrderDetail(id)
  } catch (err) {} finally { hideLoading() }
}

window.addRecord = async function(orderId) {
  const content = $('#recordContent')?.value?.trim()
  if (!content) return showToast('请输入跟进内容', 'error')
  showLoading()
  try {
    await api.addOrderRecord({ orderId, content, createdBy: 'admin' })
    showToast('添加成功')
    showOrderDetail(orderId)
  } catch (err) {} finally { hideLoading() }
}

window.deleteOrder = function(id, title) {
  showConfirm('删除工单', `确定要删除工单「${title}」吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      await api.deleteOrder(id)
      showToast('删除成功')
      orderState.selectedIds = orderState.selectedIds.filter(x => x !== id)
      loadOrders()
    } catch (err) {} finally { hideLoading() }
  })
}

window.orderToggleSelectAll = function(e) {
  orderState.selectedIds = e.target.checked ? orderState.list.map(o => o.id) : []
  renderOrderView()
}

window.orderToggleSelect = function(id, checked) {
  if (checked) {
    if (!orderState.selectedIds.includes(id)) orderState.selectedIds.push(id)
  } else {
    orderState.selectedIds = orderState.selectedIds.filter(x => x !== id)
  }
  renderOrderView()
}

window.orderToggleBatchMode = function() {
  orderState.batchMode = !orderState.batchMode
  if (!orderState.batchMode) {
    orderState.selectedIds = []
  }
  renderOrderView()
}

window.batchDeleteOrders = function() {
  const ids = orderState.selectedIds
  if (ids.length === 0) { showToast('请先勾选要删除的工单'); return }
  showConfirm('批量删除工单', `确定要删除选中的 ${ids.length} 个工单吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      const res = await api.batchDeleteOrders(ids)
      showToast(res.msg || '删除成功')
      orderState.selectedIds = []
      loadOrders()
    } catch (err) { showToast(err.msg || '删除失败') } finally { hideLoading() }
  })
}

// ===================== 消息通知 =====================
let msgState = { page: 1, list: [], unread: 0, startDate: '', endDate: '', orderType: '', orderStatus: '', vendorName: '', filterActive: false }

async function renderMessages() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'
  msgState.page = 1
  await loadMessages()
}

async function loadMessages() {
  try {
    const user = getAdminUser() || 'admin'
    const s = msgState
    const params = { recipient: user }
    if (s.startDate) params.startDate = s.startDate
    if (s.endDate) params.endDate = s.endDate
    if (s.orderType) params.orderType = s.orderType
    if (s.orderStatus) params.orderStatus = s.orderStatus
    if (s.vendorName) params.vendorName = s.vendorName
    const res = await api.getMessages(params)
    msgState.list = res.data.list || []
    msgState.unread = res.data.unreadCount || 0
    if (res.data.filters) msgState.filterOptions = res.data.filters
    renderMessageView()
  } catch (err) {
    $('#contentArea').innerHTML = '<div class="empty-state"><p>加载失败</p></div>'
  }
}

function renderMessageView() {
  const s = msgState
  const fo = s.filterOptions || {}
  const types = fo.orderTypes || ['维修', '安装', '保养', '检测', '其他']
  const statuses = fo.orderStatuses || []
  const vendors = fo.vendors || []

  // 筛选栏 HTML
  const filterBar = `
    <div class="msg-filter-bar">
      <div class="msg-filter-row">
        <div class="msg-filter-item">
          <label>开始日期</label>
          <input type="date" id="msgStartDate" value="${s.startDate || ''}" class="filter-input" />
        </div>
        <div class="msg-filter-item">
          <label>结束日期</label>
          <input type="date" id="msgEndDate" value="${s.endDate || ''}" class="filter-input" />
        </div>
        <div class="msg-filter-item">
          <label>工单类型</label>
          <select id="msgOrderType" class="filter-input">
            <option value="">全部类型</option>
            ${types.map(t => `<option value="${t}" ${s.orderType === t ? 'selected' : ''}>${t}</option>`).join('')}
          </select>
        </div>
        <div class="msg-filter-item">
          <label>工单进度</label>
          <select id="msgOrderStatus" class="filter-input">
            <option value="">全部进度</option>
            ${statuses.map(st => `<option value="${st}" ${s.orderStatus === st ? 'selected' : ''}>${st === 'pending' ? '待处理' : st === 'processing' ? '处理中' : st === 'completed' ? '已完成' : st === 'cancelled' ? '已取消' : st}</option>`).join('')}
          </select>
        </div>
        <div class="msg-filter-item">
          <label>维护商</label>
          <select id="msgVendorName" class="filter-input">
            <option value="">全部维护商</option>
            ${vendors.map(v => `<option value="${v}" ${s.vendorName === v ? 'selected' : ''}>${v}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="msg-filter-actions">
        <button class="btn btn-primary btn-sm" onclick="msgSearch()">搜索</button>
        <button class="btn btn-sm" onclick="msgReset()">重置</button>
        ${s.filterActive ? '<span style="font-size:12px;color:var(--primary);margin-left:8px">已启用筛选</span>' : ''}
      </div>
    </div>
  `

  // 类型标签颜色
  function typeClass(t) {
    const map = { '维修': 'type-repair', '安装': 'type-install', '保养': 'type-maintain', '检测': 'type-inspect', '其他': 'type-other' }
    return map[t] || 'type-other'
  }
  function statusText(st) {
    const map = { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' }
    return map[st] || st
  }

  $('#contentArea').innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">消息列表</span>
        <div class="btn-group">
          ${s.unread > 0 ? `<span style="color:var(--danger);font-size:13px;margin-right:8px">${s.unread} 条未读</span>
            <button class="btn btn-sm" onclick="markAllMsgRead()">全部已读</button>` : ''}
        </div>
      </div>
      ${filterBar}
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card">
      <div>
        ${s.list.length === 0
          ? '<div class="empty-state"><p>暂无消息</p></div>'
          : s.list.map(m => `
            <div class="msg-card ${m.is_read ? '' : 'msg-unread'}">
              <div class="msg-card-left">
                <span class="msg-read-badge ${m.is_read ? '' : 'msg-unread-badge'}">${m.is_read ? '已读' : '未读'}</span>
              </div>
              <div class="msg-card-body">
                <div class="msg-card-header">
                  <strong class="msg-title ${m.is_read ? '' : 'msg-title-new'}">${esc(m.title)}</strong>
                  <span class="msg-time">${formatDate(m.created_at)}</span>
                </div>
                <div class="msg-content">${esc(m.content)}</div>
                <div class="msg-meta">
                  <span class="msg-type-tag">${typeTag(m.type)}</span>
                  ${m.order_type ? `<span class="msg-type-tag ${typeClass(m.order_type)}">${esc(m.order_type)}</span>` : ''}
                  ${m.order_status ? `<span class="msg-status-tag status-${esc(m.order_status)}">${statusText(m.order_status)}</span>` : ''}
                  ${m.order_vendor ? `<span class="msg-tag-text">${esc(m.order_vendor)}</span>` : ''}
                  ${m.order_id ? '<span class="msg-order-link" onclick="showOrderDetail(' + m.order_id + ')">查看工单 #' + m.order_id + '</span>' : ''}
                </div>
              </div>
              ${!m.is_read ? `<div class="msg-card-right"><button class="btn btn-sm" onclick="markMsgRead(${m.id})">标记已读</button></div>` : ''}
            </div>
          `).join('')
        }
      </div>
    </div>
    </div>
  `
}

window.markMsgRead = async function(id) {
  try {
    await api.markRead(id)
    loadMessages()
  } catch (e) {}
}

window.markAllMsgRead = async function() {
  try {
    const user = getAdminUser() || 'admin'
    await api.markAllRead(user)
    showToast('已全部标记为已读')
    loadMessages()
  } catch (e) {}
}

window.msgSearch = function() {
  const startDate = document.getElementById('msgStartDate')?.value || ''
  const endDate = document.getElementById('msgEndDate')?.value || ''
  const orderType = document.getElementById('msgOrderType')?.value || ''
  const orderStatus = document.getElementById('msgOrderStatus')?.value || ''
  const vendorName = document.getElementById('msgVendorName')?.value || ''
  Object.assign(msgState, { startDate, endDate, orderType, orderStatus, vendorName, filterActive: !!(startDate || endDate || orderType || orderStatus || vendorName) })
  loadMessages()
}

window.msgReset = function() {
  Object.assign(msgState, { startDate: '', endDate: '', orderType: '', orderStatus: '', vendorName: '', filterActive: false })
  loadMessages()
}

// ===================== 数据统计 =====================
async function renderStatistics() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'

  try {
    const stats = await api.getStatistics()
    const { data } = stats

    const total = data.total || 0
    const maxStatusCount = Math.max(data.pending || 1, data.processing || 1, data.completed || 1, data.cancelled || 1)

    area.innerHTML = `
      <div class="admin-stats-grid">
        <div class="admin-stat-card">
          <div class="label">工单总数</div>
          <div class="value">${total}</div>
          <div class="trend">全部工单</div>
        </div>
        <div class="admin-stat-card">
          <div class="label">待处理</div>
          <div class="value">${data.pending}</div>
          <div class="trend">${total > 0 ? Math.round(data.pending/total*100) : 0}%</div>
        </div>
        <div class="admin-stat-card">
          <div class="label">处理中</div>
          <div class="value">${data.processing}</div>
          <div class="trend">${total > 0 ? Math.round(data.processing/total*100) : 0}%</div>
        </div>
        <div class="admin-stat-card">
          <div class="label">已完成</div>
          <div class="value">${data.completed}</div>
          <div class="trend">本月 ${data.monthCompleted} 单</div>
        </div>
        <div class="admin-stat-card">
          <div class="label">已取消</div>
          <div class="value">${data.cancelled}</div>
          <div class="trend">${total > 0 ? Math.round(data.cancelled/total*100) : 0}%</div>
        </div>
        <div class="admin-stat-card">
          <div class="label">跟进记录</div>
          <div class="value">${data.totalRecords}</div>
          <div class="trend">全部跟进记录</div>
        </div>
      </div>

      <!-- 金额汇总 -->
      <div class="admin-table-card">
        <div class="admin-table-toolbar">
          <span class="title">💵 金额汇总</span>
        </div>
        <div style="padding:20px 24px">
          <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">
            <div class="admin-stat-card stat-card--done" style="box-shadow:none;border:1px solid #D1FAE5;background:#F0FDF4">
              <div class="label">本月收入</div>
              <div class="value">¥${(data.completedAmount || 0).toLocaleString()}</div>
              <div class="trend">已完成工单费用</div>
            </div>
            <div class="admin-stat-card stat-card--alert" style="box-shadow:none;border:1px solid #FEE2E2;background:#FEF2F2">
              <div class="label">待收款</div>
              <div class="value">¥${(data.pendingAmount || 0).toLocaleString()}</div>
              <div class="trend">待处理+处理中工单费用</div>
            </div>
            <div class="admin-stat-card" style="box-shadow:none;border:1px solid #DBEAFE;background:#EFF6FF">
              <div class="label">总金额</div>
              <div class="value">¥${(data.totalAmount || 0).toLocaleString()}</div>
              <div class="trend">全部工单费用汇总</div>
            </div>
          </div>
        </div>
      </div>

      <!-- 状态分布柱状图 -->
      <div class="admin-table-card">
        <div class="admin-table-toolbar">
          <span class="title">工单状态分布</span>
        </div>
        <div style="padding:24px 32px">
          <div style="display:flex;align-items:flex-end;gap:40px;height:200px;padding:0 20px">
            ${[
              { label: '待处理', value: data.pending },
              { label: '处理中', value: data.processing },
              { label: '已完成', value: data.completed },
              { label: '已取消', value: data.cancelled }
            ].map(item => {
              const height = maxStatusCount > 0 ? Math.max((item.value / maxStatusCount) * 180, 4) : 0
              return `
                <div style="flex:1;text-align:center">
                  <div style="font-size:18px;font-weight:700;margin-bottom:8px">${item.value}</div>
                  <div style="height:${height}px;background:var(--primary)"></div>
                  <div style="font-size:12px;color:var(--gray-600);margin-top:8px">${item.label}</div>
                </div>
              `
            }).join('')}
          </div>
        </div>
      </div>

      <!-- 完成率进度 -->
      <div class="admin-table-card">
        <div class="admin-table-toolbar">
          <span class="title">工单完成率</span>
        </div>
        <div style="padding:24px 32px">
          <div style="display:flex;align-items:center;gap:20px">
            <div style="flex:1">
              <div style="height:24px;background:#F0F0F0;overflow:hidden">
                <div style="height:100%;background:var(--primary);
                  width:${total > 0 ? Math.round(data.completed / total * 100) : 0}%;
                  min-width:2px"></div>
              </div>
            </div>
            <div style="font-size:24px;font-weight:700;color:var(--text);min-width:60px;text-align:right">
              ${total > 0 ? Math.round(data.completed / total * 100) : 0}%
            </div>
          </div>
          <div style="margin-top:12px;font-size:13px;color:var(--gray-600)">
            已完成 ${data.completed} / 总工单 ${total}
          </div>
        </div>
      </div>
    `
  } catch (err) {
    area.innerHTML = '<div class="empty-state"><p>加载失败</p></div>'
  }
}

// ===================== 用户管理 =====================
let userState = { page: 1, pageSize: 15, keyword: '', status: '', online: '', total: 0, list: [], error: '', selectedIds: [], batchMode: false }

async function renderUsers() {
  userState.page = 1
  userState.error = ''
  userState.selectedIds = []
  userState.batchMode = false
  renderUserFrame()
  loadUsers()
  // 每15秒自动刷新在线状态
  if (userState._pollTimer) clearInterval(userState._pollTimer)
  userState._pollTimer = setInterval(async () => {
    if (document.getElementById('contentArea') && ($('#userTableWrap'))) {
      await loadUsersSilent()
    } else {
      clearInterval(userState._pollTimer)
      userState._pollTimer = null
    }
  }, 15000)
}

// 渲染框架（工具栏 + 加载/错误状态），数据异步填充
function renderUserFrame(errorMsg) {
  const s = userState
  const hasFilter = s.keyword || s.status !== '' || s.online !== ''
  const tip = hasFilter ? '当前有筛选条件' : '显示所有用户'

  $('#contentArea').innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">用户列表</span>
        <div class="btn-group">
          <button class="btn btn-sm btn-success" onclick="exportUsers()" title="导出当前筛选结果为Excel">导出Excel</button>
          <button class="btn btn-primary btn-sm" onclick="showUserForm()">+ 新增用户</button>
        </div>
      </div>
      <div style="padding:0 0 8px 0">
        <div class="filter-bar">
          <input type="text" id="userKeyword" placeholder="搜索姓名/手机号..." value="${escAttr(s.keyword)}"
            oninput="if(this.value===''&&userState.keyword)userSearch()"
            onkeydown="if(event.key==='Enter')userSearch()">
          <select id="userStatusFilter" onchange="userSearch()">
            <option value="">全部状态</option>
            <option value="1" ${s.status === '1' ? 'selected' : ''}>启用</option>
            <option value="0" ${s.status === '0' ? 'selected' : ''}>禁用</option>
          </select>
          <select id="userOnlineFilter" onchange="userSearch()">
            <option value="">全部在线/离线</option>
            <option value="online" ${s.online === 'online' ? 'selected' : ''}>在线</option>
            <option value="offline" ${s.online === 'offline' ? 'selected' : ''}>离线</option>
          </select>
          <button class="btn btn-sm" onclick="userSearch()">搜索</button>
          ${hasFilter ? '<button class="btn btn-sm" onclick="userClearSearch()">清除筛选</button>' : ''}
          <span id="userBatchBtnArea">
          ${s.batchMode
            ? `<button class="btn btn-sm" onclick="userToggleBatchMode()" style="margin-left:auto">取消</button>
               <button class="btn btn-sm btn-danger" onclick="batchDeleteUsers()" ${s.selectedIds.length === 0 ? 'disabled' : ''}>
                 🗑 确认删除${s.selectedIds.length > 0 ? ' (' + s.selectedIds.length + ')' : ''}
               </button>`
            : `<button class="btn btn-sm btn-danger" onclick="userToggleBatchMode()" style="margin-left:auto">
                 🗑 批量删除
               </button>`
          }
          </span>
        </div>
      </div>
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card">
      <div class="admin-table-wrap" id="userTableWrap">
          <div style="text-align:center;padding:40px;color:var(--gray-500)">
            ${errorMsg ? `<span style="color:#e74c3c">${esc(errorMsg)}</span>` : '加载中...'}
          </div>
        </div>
        <div class="admin-pagination" id="userPagination"></div>
    </div>
    </div>
  `
}

function renderUserTable() {
  const s = userState
  const totalPages = Math.ceil(s.total / s.pageSize) || 1

  const tableHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          ${s.batchMode ? '<th style="width:60px"><input type="checkbox" onchange="userToggleSelectAll(event)"> 全选</th>' : ''}
          <th>ID</th><th>姓名</th><th>手机号</th>
          <th>账号</th><th>状态</th><th>在线</th><th>OpenID</th><th>创建时间</th><th>操作</th>
        </tr>
      </thead>
      <tbody>
        ${s.list.length === 0
          ? `<tr><td colspan="${s.batchMode ? '10' : '9'}"><div class="empty-state"><p>暂无用户数据</p></div></td></tr>`
          : s.list.map((u, i) => `
            <tr>
              ${s.batchMode ? `<td><input type="checkbox" value="${u.id}" ${s.selectedIds.includes(u.id) ? 'checked' : ''} onchange="userToggleSelect(${u.id}, this.checked)"></td>` : ''}
              <td>${s.pageSize * (s.page - 1) + i + 1}</td>
              <td><strong>${esc(u.name)}</strong></td>
              <td>${esc(u.phone)}</td>
              <td><span class="tag ${u.status === 1 ? 'tag-green' : 'tag-red'}">${u.status === 1 ? '启用' : '禁用'}</span></td>
              <td><span class="tag ${u.user_status === 'online' ? 'tag-green' : 'tag-gray'}">${u.user_status === 'online' ? '在线' : '离线'}</span></td>
              <td style="font-size:12px;color:var(--gray-500);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(u.openid)}</td>
              <td>${formatDate(u.created_at)}</td>
              <td>
                <div class="btn-group">
                  <button class="btn btn-sm" onclick="showUserForm(${u.id})">编辑</button>
                  <button class="btn btn-sm btn-danger" onclick="deleteUser(${u.id},'${escAttr(u.name)}')">删除</button>
                </div>
              </td>
            </tr>`).join('')
        }
      </tbody>
    </table>
  `

  const paginationHTML = `
    <span class="info">共 ${s.total} 条，第 ${s.page}/${totalPages} 页</span>
    <button class="btn btn-sm" ${s.page <= 1 ? 'disabled' : ''} onclick="userGoPage(${s.page - 1})">上一页</button>
    <button class="btn btn-sm" ${s.page >= totalPages ? 'disabled' : ''} onclick="userGoPage(${s.page + 1})">下一页</button>
  `

  const tableWrap = $('#userTableWrap')
  if (tableWrap) tableWrap.innerHTML = tableHTML
  const paginationEl = $('#userPagination')
  if (paginationEl) paginationEl.innerHTML = paginationHTML
}

async function loadUsers() {
  const s = userState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.role) params.role = s.role
    if (s.status !== '') params.status = s.status
    if (s.online !== '') params.online = s.online
    const res = await api.getUsers(params)
    s.list = res.data.list || []
    s.total = res.data.total || 0
    s.error = ''
    if (!$('#userTableWrap')) {
      renderUserFrame()
    }
    renderUserTable()
  } catch (err) {
    s.list = []
    s.total = 0
    s.error = err.msg || err.message || '加载失败，请检查服务器连接'
    renderUserFrame(s.error)
  }
}

// 静默刷新（不覆盖错误状态，不重建框架）
async function loadUsersSilent() {
  const s = userState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.role) params.role = s.role
    if (s.status !== '') params.status = s.status
    if (s.online !== '') params.online = s.online
    const res = await api.getUsers(params)
    s.list = res.data.list || []
    s.total = res.data.total || 0
    renderUserTable()
  } catch (err) {
    // 静默忽略刷新错误
  }
}

window.userSearch = function() {
  userState.keyword = ($('#userKeyword')?.value || '').trim()
  userState.status = $('#userStatusFilter')?.value || ''
  userState.online = $('#userOnlineFilter')?.value || ''
  userState.page = 1
  userState.selectedIds = []
  userState.batchMode = false
  loadUsers()
}

window.userClearSearch = function() {
  userState.keyword = ''
  userState.status = ''
  userState.online = ''
  userState.page = 1
  userState.selectedIds = []
  userState.batchMode = false
  loadUsers()
}

window.userGoPage = function(page) {
  userState.page = page
  loadUsers()
}

window.showUserForm = async function(id) {
  const isEdit = !!id
  let formData = { openid: '', name: '', phone: '', status: '1', remark: '' }
  if (isEdit) {
    try {
      const res = await api.getUserDetail(id)
      const u = res.data.user
      formData = { openid: u.openid, name: u.name, phone: u.phone, status: String(u.status), remark: u.remark || '' }
    } catch (err) { return }
  }

  showModal(
    isEdit ? '编辑用户' : '新增用户',
    `
      <div class="form-row">
        <div class="form-group">
          <label>OpenID <span style="color:red">*</span></label>
          <input type="text" id="uOpenid" value="${escAttr(formData.openid)}" placeholder="请输入微信OpenID" ${isEdit ? 'readonly' : ''}>
          ${isEdit ? '<span style="font-size:11px;color:#999">OpenID不可修改</span>' : ''}
        </div>
        <div class="form-group">
          <label>姓名 <span style="color:red">*</span></label>
          <input type="text" id="uName" value="${escAttr(formData.name)}" placeholder="请输入姓名">
        </div>
        <div class="form-group">
          <label>电话 <span style="color:red">*</span></label>
          <input type="text" id="uPhone" value="${escAttr(formData.phone)}" placeholder="请输入手机号码">
        </div>
        <div class="form-group">
          <label>状态</label>
          <select id="uStatus">
            <option value="1" ${formData.status === '1' ? 'selected' : ''}>启用</option>
            <option value="0" ${formData.status === '0' ? 'selected' : ''}>禁用</option>
          </select>
        </div>
        <div class="form-group" style="grid-column:1/-1">
          <label>备注</label>
          <textarea id="uRemark" rows="2" placeholder="请输入备注">${esc(formData.remark)}</textarea>
        </div>
      </div>
    `,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" onclick="saveUser(${isEdit ? id : 0})">保存</button>`
  )
}

window.saveUser = async function(id) {
  const openid = $('#uOpenid').value.trim()
  const name = $('#uName').value.trim()
  const phone = $('#uPhone').value.trim()
  if (!openid) return showToast('请输入OpenID', 'error')
  if (!name) return showToast('请输入姓名', 'error')
  if (!phone) return showToast('请输入手机号码', 'error')

  const data = {
    openid,
    name,
    phone,
    status: parseInt($('#uStatus').value),
    remark: $('#uRemark').value.trim()
  }

  showLoading()
  try {
    if (id) {
      await api.updateUser(id, data)
      showToast('修改成功')
    } else {
      await api.createUser(data)
      showToast('创建成功')
    }
    closeModal()
    loadUsers()
  } catch (err) {} finally { hideLoading() }
}

window.deleteUser = function(id, name) {
  showConfirm('删除用户', `确定要删除用户「${name}」吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      await api.deleteUser(id)
      showToast('删除成功')
      userState.selectedIds = userState.selectedIds.filter(x => x !== id)
      loadUsers()
    } catch (err) {} finally { hideLoading() }
  })
}

function updateUserBatchBtn() {
  const btn = document.querySelector('.search-bar button[onclick="batchDeleteUsers()"]')
  if (btn) {
    const count = userState.selectedIds.length
    btn.disabled = count === 0
    btn.innerHTML = '🗑 确认删除' + (count > 0 ? ' (' + count + ')' : '')
  }
}

window.userToggleSelectAll = function(e) {
  userState.selectedIds = e.target.checked ? userState.list.map(u => u.id) : []
  renderUserTable()
  updateUserBatchBtn()
}

window.userToggleSelect = function(id, checked) {
  if (checked) {
    if (!userState.selectedIds.includes(id)) userState.selectedIds.push(id)
  } else {
    userState.selectedIds = userState.selectedIds.filter(x => x !== id)
  }
  renderUserTable()
  updateUserBatchBtn()
}

window.userToggleBatchMode = function() {
  userState.batchMode = !userState.batchMode
  if (!userState.batchMode) {
    userState.selectedIds = []
  }
  renderUserTable()
  // 更新头部批次按钮
  const area = $('#userBatchBtnArea')
  if (area) {
    area.innerHTML = userState.batchMode
      ? `<button class="btn btn-sm" onclick="userToggleBatchMode()" style="margin-left:auto">取消</button>
         <button class="btn btn-sm btn-danger" onclick="batchDeleteUsers()" disabled>🗑 确认删除</button>`
      : `<button class="btn btn-sm btn-danger" onclick="userToggleBatchMode()" style="margin-left:auto">🗑 批量删除</button>`
  }
}

window.batchDeleteUsers = function() {
  const ids = userState.selectedIds
  if (ids.length === 0) { showToast('请先勾选要删除的用户'); return }
  showConfirm('批量删除用户', `确定要删除选中的 ${ids.length} 个用户吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      const res = await api.batchDeleteUsers(ids)
      showToast(res.msg || '删除成功')
      userState.selectedIds = []
      loadUsers()
    } catch (err) { showToast(err.msg || '删除失败') } finally { hideLoading() }
  })
}

window.exportUsers = async function() {
  const s = userState
  const params = {}
  if (s.keyword) params.keyword = s.keyword
  if (s.status !== '') params.status = s.status
  if (s.online !== '') params.online = s.online

  const hasFilter = s.keyword || s.status !== '' || s.online !== ''
  const tip = hasFilter ? '将导出当前筛选条件下的用户数据' : '将导出全部用户数据'

  showConfirm('导出Excel', tip + '，确认导出？', async () => {
    showLoading()
    try {
      const res = await fetch(API_BASE + '/export/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + getToken() },
        body: JSON.stringify(params)
      })
      const json = await res.json()
      if (json.code === 200) {
        const a = document.createElement('a')
        a.href = json.data.url
        a.download = json.data.filename
        document.body.appendChild(a)
        a.click()
        document.body.removeChild(a)
        showToast('导出成功：' + json.data.filename)
      } else {
        showToast(json.msg || '导出失败', 'error')
      }
    } catch (err) {
      showToast('导出失败：' + err.message, 'error')
    } finally { hideLoading() }
  })
}

// ===================== 操作日志 =====================
let logState = { page: 1, pageSize: 20, keyword: '', action: '', targetType: '', total: 0, list: [] }

async function renderLogs() {
  const area = $('#contentArea')
  area.innerHTML = '<div style="text-align:center;padding:40px;color:#999">加载中...</div>'
  logState.page = 1
  await loadLogs()
}

async function loadLogs() {
  const s = logState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.action) params.action = s.action
    if (s.targetType) params.targetType = s.targetType
    const res = await fetch(API_BASE + '/logs/list?' + new URLSearchParams(params).toString(), {
      headers: { 'Authorization': 'Bearer ' + getToken() }
    })
    const json = await res.json()
    if (json.code === 200) {
      s.list = json.data.list || []
      s.total = json.data.total || 0
      renderLogView()
    } else {
      $('#contentArea').innerHTML = '<div class="empty-state"><p>加载失败：' + esc(json.msg) + '</p></div>'
    }
  } catch (err) {
    $('#contentArea').innerHTML = '<div class="empty-state"><p>操作日志API未就绪</p><p style="font-size:12px;color:#999;margin-top:8px">请确保后端已部署 /api/logs 路由</p></div>'
  }
}


// 角色权限代码已全部移除（内部使用，统一用户角色）

function renderLogView() {
  const s = logState
  const totalPages = Math.ceil(s.total / s.pageSize) || 1
  const hasFilter = s.keyword || s.action || s.targetType

  const actionMap = { create: '新增', update: '修改', delete: '删除', transfer: '转交', status_change: '状态变更', login: '登录', access_denied: '拒绝访问', role_apply: '角色申请', role_change: '角色变更' }
  const typeMap = { customer: '客户', order: '工单', user: '用户', system: '系统', vendor: '维护商' }

  $('#contentArea').innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">操作日志 (${s.total})</span>
        <div class="btn-group">
          <button class="btn btn-sm btn-danger" onclick="clearLogs()">清空日志</button>
        </div>
      </div>
      <div style="padding:0 0 8px 0">
        <div class="filter-bar">
          <input type="text" id="logKeyword" placeholder="搜索操作人/详情..." value="${escAttr(s.keyword)}"
            onkeydown="if(event.key==='Enter')logSearch()">
          <select id="logAction" onchange="logSearch()">
            <option value="">全部操作</option>
            <option value="create" ${s.action === 'create' ? 'selected' : ''}>新增</option>
            <option value="update" ${s.action === 'update' ? 'selected' : ''}>修改</option>
            <option value="delete" ${s.action === 'delete' ? 'selected' : ''}>删除</option>
            <option value="transfer" ${s.action === 'transfer' ? 'selected' : ''}>转交</option>
            <option value="status_change" ${s.action === 'status_change' ? 'selected' : ''}>状态变更</option>
            <option value="login" ${s.action === 'login' ? 'selected' : ''}>登录</option>
            <option value="access_denied" ${s.action === 'access_denied' ? 'selected' : ''}>拒绝访问</option>
            <option value="role_apply" ${s.action === 'role_apply' ? 'selected' : ''}>角色申请</option>
            <option value="role_change" ${s.action === 'role_change' ? 'selected' : ''}>角色变更</option>
          </select>
          <select id="logTargetType" onchange="logSearch()">
            <option value="">全部对象</option>
            <option value="customer" ${s.targetType === 'customer' ? 'selected' : ''}>客户</option>
            <option value="order" ${s.targetType === 'order' ? 'selected' : ''}>工单</option>
            <option value="user" ${s.targetType === 'user' ? 'selected' : ''}>用户</option>
            <option value="system" ${s.targetType === 'system' ? 'selected' : ''}>系统</option>
            <option value="vendor" ${s.targetType === 'vendor' ? 'selected' : ''}>维护商</option>
          </select>
          <button class="btn btn-sm" onclick="logSearch()">搜索</button>
          ${hasFilter ? '<button class="btn btn-sm" onclick="logClearSearch()">清除筛选</button>' : ''}
        </div>
      </div>
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card">
        <div class="admin-table-wrap">
          <table class="admin-table">
            <thead>
              <tr>
                <th>ID</th><th>操作人</th><th>操作类型</th><th>操作对象</th><th>详情</th><th>时间</th>
              </tr>
            </thead>
            <tbody>
              ${s.list.length === 0
                ? '<tr><td colspan="6"><div class="empty-state"><p>暂无操作日志</p></div></td></tr>'
                : s.list.map(log => `
                  <tr>
                    <td>${log.id}</td>
                    <td><strong>${esc(log.operator)}</strong></td>
                    <td><span class="tag">${actionMap[log.action] || log.action}</span></td>
                    <td>${typeMap[log.target_type] || log.target_type}${log.target_id ? ' #' + log.target_id : ''}</td>
                    <td style="max-width:300px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(log.detail)}</td>
                    <td style="font-size:12px;color:var(--gray-500);white-space:nowrap">${formatDate(log.created_at)}</td>
                  </tr>`).join('')
              }
            </tbody>
          </table>
        </div>
        <div class="admin-pagination">
          <span class="info">共 ${s.total} 条，第 ${s.page}/${totalPages} 页</span>
          <button class="btn btn-sm" ${s.page <= 1 ? 'disabled' : ''} onclick="logGoPage(${s.page - 1})">上一页</button>
          <button class="btn btn-sm" ${s.page >= totalPages ? 'disabled' : ''} onclick="logGoPage(${s.page + 1})">下一页</button>
        </div>
    </div>
    </div>
  `
}

window.logSearch = function() {
  logState.keyword = ($('#logKeyword')?.value || '').trim()
  logState.action = $('#logAction')?.value || ''
  logState.targetType = $('#logTargetType')?.value || ''
  logState.page = 1
  loadLogs()
}

window.logClearSearch = function() {
  logState.keyword = ''
  logState.action = ''
  logState.targetType = ''
  logState.page = 1
  loadLogs()
}

window.logGoPage = function(page) {
  logState.page = page
  loadLogs()
}

window.clearLogs = function() {
  showConfirm('清空日志', '确定要清空所有操作日志吗？此操作不可撤销。', async () => {
    showLoading()
    try {
      const res = await fetch(API_BASE + '/logs/clear', {
        method: 'DELETE',
        headers: { 'Authorization': 'Bearer ' + getToken() }
      })
      const json = await res.json()
      if (json.code === 200) { showToast('日志已清空'); loadLogs() }
      else showToast(json.msg, 'error')
    } catch (err) { showToast('清空失败', 'error') }
    finally { hideLoading() }
  })
}

// ===================== 辅助函数 =====================
function esc(str) {
  if (!str) return ''
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function escAttr(str) {
  if (!str) return ''
  return String(str).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')
}

function formatDate(d) {
  if (!d) return ''
  const dt = new Date(d)
  if (isNaN(dt.getTime())) return String(d)
  const pad = n => String(n).padStart(2, '0')
  return `${dt.getFullYear()}-${pad(dt.getMonth()+1)}-${pad(dt.getDate())} ${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`
}

/* ========== 顶部实时时钟 ========== */
let clockTimer = null
function startClock() {
  stopClock()
  updateClock()
  clockTimer = setInterval(updateClock, 1000)
}
function stopClock() {
  if (clockTimer) { clearInterval(clockTimer); clockTimer = null }
}
function updateClock() {
  const el = document.getElementById('liveClock')
  if (!el) { stopClock(); return }
  const now = new Date()
  const weekDays = ['日', '一', '二', '三', '四', '五', '六']
  const pad = n => String(n).padStart(2, '0')
  el.textContent = `${now.getFullYear()}年${now.getMonth()+1}月${now.getDate()}日 ${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())} 星期${weekDays[now.getDay()]}`
}

function statusTag(status) {
  const map = {
    pending:    '<span class="status-badge pending">待处理</span>',
    processing: '<span class="status-badge processing">处理中</span>',
    completed:  '<span class="status-badge completed">已完成</span>',
    cancelled:  '<span class="status-badge cancelled">已取消</span>'
  }
  return map[status] || status
}

function statusLabel(status) {
  const map = { pending: '待处理', processing: '处理中', completed: '已完成', cancelled: '已取消' }
  return map[status] || status
}

function priorityTag(priority) {
  const map = {
    high: '<span class="tag tag-orange">高</span>',
    medium: '<span class="tag tag-blue">中</span>',
    low: '<span class="tag tag-gray">低</span>'
  }
  return map[priority] || priority
}

function typeTag(type) {
  const map = {
    order_update: '工单更新',
    transfer: '工单转交',
    system: '系统通知'
  }
  return map[type] || (type || '其他')
}

// ===================== 维护商管理 =====================
let vendorState = { list: [], total: 0, page: 1, pageSize: 20, keyword: '', status: '', error: '', selectedIds: [], batchMode: false }

window.renderVendors = function() {
  const area = $('#contentArea')
  if (!$('#vendorTableWrap')) {
    vendorState.selectedIds = []
    vendorState.batchMode = false
    renderVendorFrame()
  }
  loadVendors()
}

function renderVendorFrame(errorMsg) {
  const area = $('#contentArea')
  area.innerHTML = `
    <div class="page-sticky-top">
      <div class="admin-table-toolbar">
        <span class="title">维护商管理</span>
        <div style="display:flex;gap:8px">
          <input type="text" id="vendorKeyword" placeholder="搜索维护商名称/用户ID/电话" value="${escAttr(vendorState.keyword)}"
            oninput="if(this.value===''&&vendorState.keyword)vendorSearch()"
            onkeydown="if(event.key==='Enter')vendorSearch()" style="width:220px">
          <select id="vendorStatusFilter" onchange="vendorSearch()" style="width:120px">
            <option value="">全部状态</option>
            <option value="1" ${vendorState.status === '1' ? 'selected' : ''}>启用</option>
            <option value="0" ${vendorState.status === '0' ? 'selected' : ''}>禁用</option>
          </select>
          <button class="btn" onclick="vendorSearch()">查询</button>
          <button class="btn" onclick="vendorClearSearch()">重置</button>
          <span id="vendorBatchBtnArea">
          ${vendorState.batchMode
            ? `<button class="btn" onclick="vendorToggleBatchMode()">取消</button>
               <button class="btn btn-danger" onclick="batchDeleteVendors()" ${vendorState.selectedIds.length === 0 ? 'disabled' : ''}>
                 🗑 确认删除${vendorState.selectedIds.length > 0 ? ' (' + vendorState.selectedIds.length + ')' : ''}
               </button>`
            : `<button class="btn btn-danger" onclick="vendorToggleBatchMode()">
                 🗑 批量删除
               </button>`
          }
          </span>
          <button class="btn btn-primary" onclick="showVendorForm()">+ 新增维护商</button>
        </div>
      </div>
    </div>
    <div class="admin-scroll-content">
      <div class="admin-table-card" style="margin-top:16px">
      <div id="vendorTableWrap"></div>
      <div class="admin-pagination" id="vendorPagination"></div>
    </div>
    </div>
  `
}

function renderVendorTable() {
  const s = vendorState
  const list = s.list
  if (list.length === 0) {
    $('#vendorTableWrap').innerHTML = '<div class="empty-state"><p>暂无数据</p></div>'
    $('#vendorPagination').innerHTML = ''
    return
  }

  const rows = list.map((v, i) => `
    <tr>
      ${s.batchMode ? `<td><input type="checkbox" value="${v.id}" ${s.selectedIds.includes(v.id) ? 'checked' : ''} onchange="vendorToggleSelect(${v.id}, this.checked)"></td>` : ''}
      <td>${s.pageSize * (s.page - 1) + i + 1}</td>
      <td>${esc(v.name)}</td>
      <td>${esc(v.user_id)}</td>
      <td>${esc(v.phone || '-')}</td>
      <td>${esc(v.remark || '-')}</td>
      <td>${v.status === 1 ? '<span class="tag tag-green">启用</span>' : '<span class="tag tag-red">禁用</span>'}</td>
      <td>${formatDate(v.created_at)}</td>
      <td>
        <button class="btn btn-sm" onclick="showVendorForm(${v.id})">编辑</button>
        <button class="btn btn-sm btn-danger" onclick="deleteVendor(${v.id}, '${escAttr(v.name)}')">删除</button>
      </td>
    </tr>
  `).join('')

  const totalPages = Math.ceil(s.total / s.pageSize)
  const tableHTML = `
    <table class="admin-table">
      <thead>
        <tr>
          ${s.batchMode ? '<th style="width:60px"><input type="checkbox" onchange="vendorToggleSelectAll(event)"> 全选</th>' : ''}
          <th>ID</th><th>维护商名称</th><th>用户ID</th><th>联系电话</th><th>备注</th><th>状态</th><th>创建时间</th><th>操作</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>
  `
  const paginationHTML = `
    <span style="color:#666;font-size:12px">共 ${s.total} 条，第 ${s.page}/${totalPages} 页</span>
    <button class="btn btn-sm" ${s.page <= 1 ? 'disabled' : ''} onclick="vendorGoPage(${s.page - 1})">上一页</button>
    <button class="btn btn-sm" ${s.page >= totalPages ? 'disabled' : ''} onclick="vendorGoPage(${s.page + 1})">下一页</button>
  `

  const tableWrap = $('#vendorTableWrap')
  if (tableWrap) tableWrap.innerHTML = tableHTML
  const paginationEl = $('#vendorPagination')
  if (paginationEl) paginationEl.innerHTML = paginationHTML
}

async function loadVendors() {
  const s = vendorState
  try {
    const params = { page: s.page, pageSize: s.pageSize }
    if (s.keyword) params.keyword = s.keyword
    if (s.status !== '') params.status = s.status
    const res = await api.getVendors(params)
    s.list = res.data.list || []
    s.total = res.data.total || 0
    s.error = ''
    if (!$('#vendorTableWrap')) {
      renderVendorFrame()
    }
    renderVendorTable()
  } catch (err) {
    s.list = []
    s.total = 0
    s.error = err.msg || err.message || '加载失败'
    renderVendorFrame(s.error)
  }
}

window.vendorSearch = function() {
  vendorState.keyword = ($('#vendorKeyword')?.value || '').trim()
  vendorState.status = $('#vendorStatusFilter')?.value || ''
  vendorState.page = 1
  vendorState.selectedIds = []
  vendorState.batchMode = false
  loadVendors()
}

window.vendorClearSearch = function() {
  vendorState.keyword = ''
  vendorState.status = ''
  vendorState.page = 1
  vendorState.selectedIds = []
  vendorState.batchMode = false
  loadVendors()
}

window.vendorGoPage = function(page) {
  vendorState.page = page
  loadVendors()
}

window.showVendorForm = async function(id) {
  const isEdit = !!id
  let formData = { name: '', user_id: '', phone: '', remark: '', status: '1' }
  if (isEdit) {
    try {
      const res = await api.getVendorDetail(id)
      const v = res.data
      formData = { name: v.name, user_id: v.user_id, phone: v.phone || '', remark: v.remark || '', status: String(v.status) }
    } catch (err) { return }
  }

  showModal(
    isEdit ? '编辑维护商' : '新增维护商',
    `
      <div class="form-row">
        <div class="form-group">
          <label>维护商名称 <span style="color:red">*</span></label>
          <input type="text" id="vName" value="${escAttr(formData.name)}" placeholder="请输入维护商名称">
        </div>
        <div class="form-group">
          <label>用户ID <span style="color:red">*</span></label>
          <input type="text" id="vUserId" value="${escAttr(formData.user_id)}" placeholder="请输入用户ID" ${isEdit ? 'readonly' : ''}>
          ${isEdit ? '<span style="font-size:11px;color:#999">用户ID不可修改</span>' : ''}
        </div>
        <div class="form-group">
          <label>联系电话</label>
          <input type="text" id="vPhone" value="${escAttr(formData.phone)}" placeholder="请输入联系电话">
        </div>
        <div class="form-group">
          <label>状态</label>
          <select id="vStatus">
            <option value="1" ${formData.status === '1' ? 'selected' : ''}>启用</option>
            <option value="0" ${formData.status === '0' ? 'selected' : ''}>禁用</option>
          </select>
        </div>
        <div class="form-group" style="grid-column:1/-1">
          <label>备注</label>
          <textarea id="vRemark" rows="2" placeholder="请输入备注">${esc(formData.remark)}</textarea>
        </div>
      </div>
    `,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" onclick="saveVendor(${isEdit ? id : 0})">保存</button>`
  )
}

window.saveVendor = async function(id) {
  const name = $('#vName').value.trim()
  const user_id = $('#vUserId').value.trim()
  if (!name) return showToast('请输入维护商名称', 'error')
  if (!user_id) return showToast('请输入用户ID', 'error')

  const data = {
    name,
    user_id,
    phone: $('#vPhone').value.trim(),
    remark: $('#vRemark').value.trim(),
    status: parseInt($('#vStatus').value)
  }

  showLoading()
  try {
    if (id) {
      await api.updateVendor(id, data)
      showToast('修改成功')
    } else {
      await api.createVendor(data)
      showToast('创建成功')
    }
    closeModal()
    loadVendors()
  } catch (err) {} finally { hideLoading() }
}

window.deleteVendor = function(id, name) {
  showConfirm('删除维护商', `确定要删除维护商「${name}」吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      await api.deleteVendor(id)
      showToast('删除成功')
      vendorState.selectedIds = vendorState.selectedIds.filter(x => x !== id)
      loadVendors()
    } catch (err) {} finally { hideLoading() }
  })
}

function updateVendorBatchBtn() {
  const btn = document.querySelector('.admin-table-toolbar button[onclick="batchDeleteVendors()"]')
  if (btn) {
    const count = vendorState.selectedIds.length
    btn.disabled = count === 0
    btn.innerHTML = '🗑 确认删除' + (count > 0 ? ' (' + count + ')' : '')
  }
}

window.vendorToggleSelectAll = function(e) {
  vendorState.selectedIds = e.target.checked ? vendorState.list.map(v => v.id) : []
  renderVendorTable()
  updateVendorBatchBtn()
}

window.vendorToggleSelect = function(id, checked) {
  if (checked) {
    if (!vendorState.selectedIds.includes(id)) vendorState.selectedIds.push(id)
  } else {
    vendorState.selectedIds = vendorState.selectedIds.filter(x => x !== id)
  }
  renderVendorTable()
  updateVendorBatchBtn()
}

window.vendorToggleBatchMode = function() {
  vendorState.batchMode = !vendorState.batchMode
  if (!vendorState.batchMode) {
    vendorState.selectedIds = []
  }
  renderVendorTable()
  // 更新头部批次按钮
  const area = $('#vendorBatchBtnArea')
  if (area) {
    area.innerHTML = vendorState.batchMode
      ? `<button class="btn" onclick="vendorToggleBatchMode()">取消</button>
         <button class="btn btn-danger" onclick="batchDeleteVendors()" disabled>🗑 确认删除</button>`
      : `<button class="btn btn-danger" onclick="vendorToggleBatchMode()">🗑 批量删除</button>`
  }
}

window.batchDeleteVendors = function() {
  const ids = vendorState.selectedIds
  if (ids.length === 0) { showToast('请先勾选要删除的维护商'); return }
  showConfirm('批量删除维护商', `确定要删除选中的 ${ids.length} 个维护商吗？此操作不可撤销。`, async () => {
    showLoading()
    try {
      const res = await api.batchDeleteVendors(ids)
      showToast(res.msg || '删除成功')
      vendorState.selectedIds = []
      loadVendors()
    } catch (err) { showToast(err.msg || '删除失败') } finally { hideLoading() }
  })
}

// 更新 routes 中的 vendors 渲染函数引用
routes.vendors.render = renderVendors

// ===================== 初始化 =====================
function init() {
  // 检查登录状态
  const token = getToken()
  if (token) {
    // 验证token有效性
    fetch(API_BASE + '/admin/check', {
      headers: { 'Authorization': 'Bearer ' + token }
    }).then(res => res.json()).then(json => {
      if (json.code === 200) {
        $('#loginPage').style.display = 'none'
        $('#adminWrapper').style.display = 'flex'
        startClock()
        navigate()
      } else {
        clearToken()
        showLogin()
      }
    }).catch(() => {
      // 网络错误，允许离线使用(已有token)
      $('#loginPage').style.display = 'none'
      $('#adminWrapper').style.display = 'flex'
      startClock()
      navigate()
    })
  } else {
    showLogin()
  }
}

// 页面加载完成后初始化
document.addEventListener('DOMContentLoaded', init)
