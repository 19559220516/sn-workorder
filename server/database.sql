-- ========================================
-- SN售后工单系统 数据库建表脚本
-- 执行方式: mysql -u root -p < database.sql
-- ========================================

CREATE DATABASE IF NOT EXISTS sn_aftersales
  DEFAULT CHARACTER SET utf8mb4
  DEFAULT COLLATE utf8mb4_unicode_ci;

USE sn_aftersales;

-- 1. 用户表
CREATE TABLE IF NOT EXISTS users (
  id          INT PRIMARY KEY AUTO_INCREMENT,
  openid      VARCHAR(64)  NOT NULL UNIQUE  COMMENT '微信openid',
  name        VARCHAR(32)  NOT NULL          COMMENT '用户ID',
  phone       VARCHAR(20)  DEFAULT ''        COMMENT '手机号',
  avatar      VARCHAR(255) DEFAULT ''        COMMENT '头像URL',
  role        VARCHAR(20)  NOT NULL DEFAULT 'employee' COMMENT '角色: employee/supervisor',
  status      TINYINT      NOT NULL DEFAULT 1 COMMENT '状态: 1=启用 0=禁用',
  remark      VARCHAR(255) DEFAULT ''        COMMENT '备注',
  user_status VARCHAR(10)  NOT NULL DEFAULT 'online' COMMENT '用户状态: online=在线 offline=离线',
  created_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- 2. 客户表
CREATE TABLE IF NOT EXISTS vendors (
  id          INT PRIMARY KEY AUTO_INCREMENT,
  name        VARCHAR(64)   NOT NULL              COMMENT '维护商名称',
  user_id     VARCHAR(32)   NOT NULL UNIQUE       COMMENT '用户ID',
  phone       VARCHAR(20)   DEFAULT ''            COMMENT '联系电话',
  remark      VARCHAR(255)  DEFAULT ''            COMMENT '备注',
  status      TINYINT       NOT NULL DEFAULT 1    COMMENT '状态: 1=启用 0=禁用',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_user_id (user_id),
  INDEX idx_status  (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='维护商表';

CREATE TABLE IF NOT EXISTS customers (
  id           INT PRIMARY KEY AUTO_INCREMENT,
  billing_id   VARCHAR(64)  DEFAULT ''        COMMENT '计费ID',
  audit_id     VARCHAR(64)  DEFAULT ''        COMMENT '审计ID',
  name         VARCHAR(64)  NOT NULL          COMMENT '客户名称',
  contact_name VARCHAR(32)  DEFAULT ''        COMMENT '联系人',
  phone        VARCHAR(20)  DEFAULT ''        COMMENT '联系电话',
  company      VARCHAR(128) DEFAULT ''        COMMENT '公司名称',
  address      VARCHAR(255) DEFAULT ''        COMMENT '地址',
  created_by   VARCHAR(32)  NOT NULL          COMMENT '创建人',
  vendor_name  VARCHAR(64)  DEFAULT ''        COMMENT '维护商',
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='客户表';

-- 3. 工单表
CREATE TABLE IF NOT EXISTS orders (
  id            INT PRIMARY KEY AUTO_INCREMENT,
  customer_id   INT           NOT NULL              COMMENT '客户ID',
  customer_name VARCHAR(64)   NOT NULL              COMMENT '客户名称',
  title         VARCHAR(128)  NOT NULL              COMMENT '工单标题',
  description   TEXT          DEFAULT NULL          COMMENT '工单描述',
  status        VARCHAR(20)   NOT NULL DEFAULT 'pending' COMMENT '状态: pending/processing/completed/cancelled',
  priority      VARCHAR(10)   NOT NULL DEFAULT 'medium'  COMMENT '优先级: high/medium/low',
  type          VARCHAR(20)   NOT NULL DEFAULT '维修'     COMMENT '工单类型',
  created_by    VARCHAR(32)   NOT NULL              COMMENT '创建人',
  assigned_to   VARCHAR(32)   NOT NULL              COMMENT '负责人',
  cost          DECIMAL(10,2) DEFAULT NULL          COMMENT '费用',
  vendor_name   VARCHAR(64)   DEFAULT ''            COMMENT '维护商名称',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_customer (customer_id),
  INDEX idx_status   (status),
  INDEX idx_creator  (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单表';

-- 4. 跟进记录表
CREATE TABLE IF NOT EXISTS order_records (
  id          INT PRIMARY KEY AUTO_INCREMENT,
  order_id    INT           NOT NULL              COMMENT '工单ID',
  content     TEXT          NOT NULL              COMMENT '跟进内容',
  images      TEXT          NULL                  COMMENT '图片URL列表(JSON)',
  created_by  VARCHAR(32)   NOT NULL              COMMENT '记录人',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_order (order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单跟进记录表';

-- 5. 消息通知表
CREATE TABLE IF NOT EXISTS messages (
  id          INT PRIMARY KEY AUTO_INCREMENT,
  type        VARCHAR(30)   NOT NULL DEFAULT 'system' COMMENT '类型: order_update/transfer/system',
  title       VARCHAR(128)  NOT NULL              COMMENT '标题',
  content     VARCHAR(512)  DEFAULT ''            COMMENT '内容',
  order_id    INT           DEFAULT NULL          COMMENT '关联工单ID',
  recipient   VARCHAR(32)   NOT NULL              COMMENT '接收人',
  is_read     TINYINT       NOT NULL DEFAULT 0    COMMENT '已读: 1=是 0=否',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_recipient (recipient)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='消息通知表';

-- 6. 角色申请审批表
CREATE TABLE IF NOT EXISTS role_applications (
  id            INT PRIMARY KEY AUTO_INCREMENT,
  openid        VARCHAR(64)   NOT NULL              COMMENT '申请人openid',
  user_name     VARCHAR(32)   NOT NULL              COMMENT '申请人姓名',
  apply_role    VARCHAR(20)   NOT NULL              COMMENT '申请角色: supervisor/admin',
  reason        VARCHAR(255)  DEFAULT ''            COMMENT '申请理由',
  status        VARCHAR(20)   NOT NULL DEFAULT 'pending' COMMENT '状态: pending=待审批 approved=已通过 rejected=已拒绝',
  reviewed_by   VARCHAR(32)   DEFAULT NULL          COMMENT '审批人',
  review_remark VARCHAR(255)  DEFAULT ''            COMMENT '审批备注',
  reviewed_at   DATETIME      DEFAULT NULL          COMMENT '审批时间',
  created_at    DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_openid  (openid),
  INDEX idx_status  (status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='角色申请审批表';

-- ========================================
-- 初始数据
-- ========================================

INSERT INTO users (openid, name, phone, role) VALUES
('wx_employee_001', '赵员工', '13800000001', 'employee'),
('wx_employee_002', '李员工', '13800000002', 'employee'),
('wx_supervisor_001', '王主管', '13800000003', 'supervisor');

INSERT INTO customers (name, phone, company, address, created_by) VALUES
('张三科技', '13800138001', '张三科技有限公司', '北京市朝阳区XX路100号', '王主管'),
('李四商贸', '13900139002', '李四商贸有限公司', '上海市浦东新区XX路200号', '王主管'),
('王五实业', '13700137003', '王五实业集团', '广州市天河区XX路300号', '赵员工');

INSERT INTO orders (customer_id, customer_name, title, description, status, priority, type, created_by, assigned_to, cost) VALUES
(1, '张三科技', '设备维修-打印机卡纸', '打印机频繁卡纸，需要上门检修', 'pending', 'high', '维修', '赵员工', '赵员工', 1500.00),
(2, '李四商贸', '网络故障排查', '公司内部网络不稳定，经常断线', 'processing', 'medium', '维修', '赵员工', '赵员工', 800.00),
(3, '王五实业', '软件安装咨询', '需要安装办公软件并配置邮箱', 'completed', 'low', '咨询', '李员工', '李员工', 300.00);

INSERT INTO order_records (order_id, content, created_by) VALUES
(2, '已初步排查，疑似交换机故障', '赵员工'),
(3, '已完成软件安装和邮箱配置', '李员工');

INSERT INTO messages (type, title, content, order_id, recipient, is_read) VALUES
('order_update', '工单状态更新', '工单【设备维修-打印机卡纸】状态已更新为"处理中"', 1, '赵员工', 0),
('transfer', '工单转交通知', '王主管将工单【网络故障排查】转交给您，请及时处理', 2, '赵员工', 0),
('system', '系统通知', '请及时处理本周待完工单', NULL, '赵员工', 1),
('system', '系统通知', '请及时处理本周待完工单', NULL, '李员工', 0);
