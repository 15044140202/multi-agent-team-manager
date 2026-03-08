#!/usr/bin/env node

/**
 * Multi-Agent Team Manager
 * 团队经理主控制器 - 智能管理多agent协同工作系统
 */

const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const chalk = require('chalk');
const yargs = require('yargs');
const { hideBin } = require('yargs/helpers');
const { v4: uuidv4 } = require('uuid');
const _ = require('lodash');
const moment = require('moment');

class TeamManager extends EventEmitter {
  constructor(config = {}) {
    super();
    
    // 默认配置
    this.config = _.defaultsDeep(config, {
      teamName: '未命名团队',
      teamId: uuidv4(),
      maxAgents: 5,
      autoAssign: true,
      communication: {
        enabled: true,
        channels: ['direct', 'broadcast', 'file-share']
      },
      monitoring: {
        enabled: true,
        interval: 10000,
        alerts: true
      },
      recovery: {
        autoBackup: true,
        backupInterval: 300000 // 5分钟
      },
      logging: {
        level: 'info',
        file: path.join(process.cwd(), 'team-manager.log')
      }
    });
    
    // 状态管理
    this.state = {
      initialized: false,
      running: false,
      agents: new Map(), // agentId -> agentInfo
      tasks: new Map(), // taskId -> taskInfo
      communications: [], // 通信记录
      performance: {}, // 性能指标
      lastBackup: null
    };
    
    // 组件实例
    this.components = {
      scheduler: null,
      communicator: null,
      monitor: null,
      roleManager: null,
      conflictResolver: null,
      fileSyncManager: null
    };
    
    // 初始化日志
    this.initLogging();
    
    console.log(chalk.cyan(`🚀 团队经理初始化: ${this.config.teamName} (ID: ${this.config.teamId})`));
  }
  
  /**
   * 初始化日志系统
   */
  initLogging() {
    const logDir = path.dirname(this.config.logging.file);
    if (!fs.existsSync(logDir)) {
      fs.mkdirSync(logDir, { recursive: true });
    }
    
    this.logStream = fs.createWriteStream(this.config.logging.file, { flags: 'a' });
    
    this.log('info', `团队经理初始化: ${this.config.teamName}`);
  }
  
  /**
   * 记录日志
   */
  log(level, message, data = {}) {
    const timestamp = moment().format('YYYY-MM-DD HH:mm:ss');
    const logEntry = {
      timestamp,
      level,
      teamId: this.config.teamId,
      teamName: this.config.teamName,
      message,
      data
    };
    
    // 写入文件
    this.logStream.write(JSON.stringify(logEntry) + '\n');
    
    // 控制台输出
    if (level === 'error') {
      console.error(chalk.red(`[${timestamp}] ${message}`));
    } else if (level === 'warn') {
      console.warn(chalk.yellow(`[${timestamp}] ${message}`));
    } else if (this.config.logging.level === 'debug' || level === 'info') {
      console.log(chalk.gray(`[${timestamp}] ${message}`));
    }
    
    // 触发事件
    this.emit('log', logEntry);
  }
  
  /**
   * 初始化团队
   */
  async initialize() {
    if (this.state.initialized) {
      this.log('warn', '团队已经初始化');
      return true;
    }
    
    try {
      this.log('info', '开始初始化团队...');
      
      // 1. 加载组件
      await this.loadComponents();
      
      // 2. 初始化通信系统
      await this.initializeCommunication();
      
      // 3. 设置监控
      await this.setupMonitoring();
      
      // 4. 创建备份系统
      await this.setupBackup();
      
      this.state.initialized = true;
      this.log('info', '团队初始化完成');
      
      this.emit('initialized', this.state);
      
      return true;
    } catch (error) {
      this.log('error', '团队初始化失败', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 加载组件
   */
  async loadComponents() {
    this.log('info', '加载团队组件...');
    
    // 这里会动态加载其他组件
    // 为了简化，我们先创建占位符
    
    this.components.scheduler = {
      scheduleTask: async (task) => {
        this.log('info', `调度任务: ${task.title}`);
        return { scheduled: true, taskId: task.id };
      },
      rescheduleTask: async (taskId, reason) => {
        this.log('info', `重新调度任务: ${taskId}`, { reason });
        return { rescheduled: true };
      }
    };
    
    this.components.communicator = {
      sendMessage: async (from, to, message) => {
        this.log('info', `发送消息: ${from} -> ${to}`, { message });
        return { sent: true };
      },
      broadcast: async (message) => {
        this.log('info', '广播消息', { message });
        return { broadcasted: true };
      }
    };
    
    this.components.monitor = {
      startMonitoring: async () => {
        this.log('info', '启动监控');
        return { monitoring: true };
      },
      getMetrics: async () => {
        return {
          agents: this.state.agents.size,
          tasks: this.state.tasks.size,
          performance: this.state.performance
        };
      }
    };
    
    this.log('info', '团队组件加载完成');
  }
  
  /**
   * 初始化通信系统
   */
  async initializeCommunication() {
    this.log('info', '初始化通信系统...');
    
    // 设置通信事件监听
    this.on('agent_message', this.handleAgentMessage.bind(this));
    this.on('task_update', this.handleTaskUpdate.bind(this));
    this.on('agent_status_change', this.handleAgentStatusChange.bind(this));
    
    this.log('info', '通信系统初始化完成');
  }
  
  /**
   * 设置监控
   */
  async setupMonitoring() {
    if (!this.config.monitoring.enabled) {
      return;
    }
    
    this.log('info', '设置监控系统...');
    
    // 启动定期监控
    this.monitoringInterval = setInterval(() => {
      this.collectMetrics();
    }, this.config.monitoring.interval);
    
    this.log('info', '监控系统设置完成');
  }
  
  /**
   * 收集性能指标
   */
  async collectMetrics() {
    const metrics = {
      timestamp: Date.now(),
      agents: {
        total: this.state.agents.size,
        active: Array.from(this.state.agents.values()).filter(a => a.status === 'active').length,
        idle: Array.from(this.state.agents.values()).filter(a => a.status === 'idle').length,
        busy: Array.from(this.state.agents.values()).filter(a => a.status === 'busy').length
      },
      tasks: {
        total: this.state.tasks.size,
        pending: Array.from(this.state.tasks.values()).filter(t => t.status === 'pending').length,
        inProgress: Array.from(this.state.tasks.values()).filter(t => t.status === 'in_progress').length,
        completed: Array.from(this.state.tasks.values()).filter(t => t.status === 'completed').length,
        failed: Array.from(this.state.tasks.values()).filter(t => t.status === 'failed').length
      },
      performance: {
        avgResponseTime: 0,
        successRate: 1.0,
        communicationLatency: 0
      }
    };
    
    this.state.performance = metrics;
    this.emit('metrics', metrics);
    
    // 检查警报条件
    this.checkAlerts(metrics);
  }
  
  /**
   * 检查警报
   */
  checkAlerts(metrics) {
    const alerts = [];
    
    // 检查agent状态
    if (metrics.agents.active === 0 && metrics.tasks.pending > 0) {
      alerts.push({
        type: 'no_active_agents',
        message: '没有活跃的agents，但有待处理任务',
        severity: 'high'
      });
    }
    
    // 检查任务失败率
    const failureRate = metrics.tasks.failed / Math.max(metrics.tasks.total, 1);
    if (failureRate > 0.1) { // 失败率超过10%
      alerts.push({
        type: 'high_failure_rate',
        message: `任务失败率过高: ${(failureRate * 100).toFixed(1)}%`,
        severity: 'medium'
      });
    }
    
    // 触发警报
    if (alerts.length > 0) {
      alerts.forEach(alert => {
        this.log('warn', `警报: ${alert.message}`);
        this.emit('alert', alert);
      });
    }
  }
  
  /**
   * 设置备份系统
   */
  async setupBackup() {
    if (!this.config.recovery.autoBackup) {
      return;
    }
    
    this.log('info', '设置备份系统...');
    
    // 定期备份
    this.backupInterval = setInterval(() => {
      this.createBackup();
    }, this.config.recovery.backupInterval);
    
    this.log('info', '备份系统设置完成');
  }
  
  /**
   * 创建备份
   */
  async createBackup() {
    try {
      const backupData = {
        timestamp: Date.now(),
        config: this.config,
        state: {
          agents: Array.from(this.state.agents.entries()),
          tasks: Array.from(this.state.tasks.entries()),
          communications: this.state.communications.slice(-100) // 最近100条通信
        }
      };
      
      const backupDir = path.join(process.cwd(), 'backups');
      if (!fs.existsSync(backupDir)) {
        fs.mkdirSync(backupDir, { recursive: true });
      }
      
      const backupFile = path.join(backupDir, `backup-${Date.now()}.json`);
      fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2));
      
      this.state.lastBackup = Date.now();
      this.log('info', `备份创建成功: ${backupFile}`);
      
      this.emit('backup', backupFile);
      
    } catch (error) {
      this.log('error', '备份创建失败', { error: error.message });
    }
  }
  
  /**
   * 添加Agent到团队
   */
  async addAgent(agentInfo) {
    const agentId = agentInfo.id || uuidv4();
    
    const agent = {
      id: agentId,
      name: agentInfo.name || `Agent-${agentId.substring(0, 8)}`,
      role: agentInfo.role || 'general',
      skills: agentInfo.skills || [],
      status: 'idle',
      performance: {
        tasksCompleted: 0,
        tasksFailed: 0,
        avgCompletionTime: 0,
        lastActive: Date.now()
      },
      config: agentInfo.config || {}
    };
    
    this.state.agents.set(agentId, agent);
    
    this.log('info', `Agent添加成功: ${agent.name} (${agentId})`);
    this.emit('agent_added', agent);
    
    return agent;
  }
  
  /**
   * 移除Agent
   */
  async removeAgent(agentId, reason = '手动移除') {
    if (!this.state.agents.has(agentId)) {
      throw new Error(`Agent不存在: ${agentId}`);
    }
    
    const agent = this.state.agents.get(agentId);
    
    // 重新分配该agent的任务
    const agentTasks = Array.from(this.state.tasks.values())
      .filter(task => task.assignee === agentId && task.status === 'in_progress');
    
    for (const task of agentTasks) {
      await this.rescheduleTask(task.id, `Agent移除: ${reason}`);
    }
    
    this.state.agents.delete(agentId);
    
    this.log('info', `Agent移除成功: ${agent.name}`, { reason });
    this.emit('agent_removed', { agent, reason });
    
    return true;
  }
  
  /**
   * 添加任务
   */
  async addTask(taskInfo) {
    const taskId = taskInfo.id || uuidv4();
    
    const task = {
      id: taskId,
      title: taskInfo.title,
      description: taskInfo.description || '',
      priority: taskInfo.priority || 'medium',
      status: 'pending',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      assignee: null,
      estimatedTime: taskInfo.estimatedTime || 3600000, // 默认1小时
      actualTime: 0,
      dependencies: taskInfo.dependencies || [],
      metadata: taskInfo.metadata || {}
    };
    
    this.state.tasks.set(taskId, task);
    
    this.log('info', `任务添加成功: ${task.title} (${taskId})`);
    this.emit('task_added', task);
    
    // 自动分配任务
    if (this.config.autoAssign) {
      await this.assignTask(taskId);
    }
    
    return task;
  }
  
  /**
   * 分配任务
   */
  async assignTask(taskId) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }
    
    if (task.status !== 'pending') {
      throw new Error(`任务状态不是pending: ${task.status}`);
    }
    
    // 查找合适的agent
    const availableAgents = Array.from(this.state.agents.values())
      .filter(agent => agent.status === 'idle' || agent.status === 'active');
    
    if (availableAgents.length === 0) {
      this.log('warn', `没有可用agents分配任务: ${task.title}`);
      return null;
    }
    
    // 简单的负载均衡：选择第一个可用agent
    const agent = availableAgents[0];
    
    task.assignee = agent.id;
    task.status = 'in_progress';
    task.updatedAt = Date.now();
    
    agent.status = 'busy';
    agent.performance.lastActive = Date.now();
    
    this.log('info', `任务分配成功: ${task.title} -> ${agent.name}`);
    this.emit('task_assigned', { task, agent });
    
    // 通知agent
    await this.notifyAgent(agent.id, {
      type: 'task_assignment',
      task: _.omit(task, ['metadata']), // 移除可能敏感的数据
      timestamp: Date.now()
    });
    
    return { task, agent };
  }
  
  /**
   * 重新调度任务
   */
  async rescheduleTask(taskId, reason) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }
    
    // 如果任务有分配者，更新其状态
    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent && agent.status === 'busy') {
        agent.status = 'active';
      }
    }
    
    // 重置任务状态
    task.assignee = null;
    task.status = 'pending';
    task.updatedAt = Date.now();
    
    this.log('info', `任务重新调度: ${task.title}`, { reason });
    this.emit('task_rescheduled', { task, reason });
    
    // 重新分配
    if (this.config.autoAssign) {
      await this.assignTask(taskId);
    }
    
    return task;
  }
  
  /**
   * 完成任务
   */
  async completeTask(taskId, result = {}) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }
    
    if (task.status !== 'in_progress') {
      throw new Error(`任务状态不是in_progress: ${task.status}`);
    }
    
    task.status = 'completed';
    task.updatedAt = Date.now();
    task.actualTime = Date.now() - task.createdAt;
    task.result = result;
    
    // 更新agent状态和性能
    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent) {
        agent.status = 'active';
        agent.performance.tasksCompleted++;
        agent.performance.avgCompletionTime = (
          (agent.performance.avgCompletionTime * (agent.performance.tasksCompleted - 1) + task.actualTime) /
          agent.performance.tasksCompleted
        );
      }
    }
    
    this.log('info', `任务完成: ${task.title}`, { 
      time: `${task.actualTime / 1000}s`,
      assignee: task.assignee 
    });
    
    this.emit('task_completed', task);
    
    return task;
  }
  
  /**
   * 任务失败
   */
  async failTask(taskId, error) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存在: ${taskId}`);
    }
    
    task.status = 'failed';
    task.updatedAt = Date.now();
    task.error = error;
    
    // 更新agent状态
    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent) {
        agent.status = 'active';
        agent.performance.tasksFailed++;
      }
    }
    
    this.log('error', `任务失败: ${task.title}`, { error: error.message });
    this.emit('task_failed', { task, error });
    
    // 自动重试或重新调度
    if (this.config.autoAssign) {
      await this.rescheduleTask(taskId, `任务失败: ${error.message}`);
    }
    
    return false;}
module.exports = TeamManager;
