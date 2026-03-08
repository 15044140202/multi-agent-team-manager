#!/usr/bin/env node

/**
 * Progress Monitor - 实时进度监控器
 * 监控团队进度、性能指标和生成报告
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');
const moment = require('moment');

class ProgressMonitor extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      refreshInterval: 5000, // 5秒刷新
      metrics: ['progress', 'performance', 'communication'],
      alerts: {
        onStuck: true,
        onError: true,
        onTimeout: true,
        onLowPerformance: true
      },
      reporting: {
        enabled: true,
        format: 'console', // console, json, html
        interval: 60000 // 1分钟报告
      },
      visualization: {
        enabled: true,
        type: 'progress-bar' // progress-bar, chart, table
      }
    });
    
    this.state = {
      teamMetrics: new Map(),
      taskProgress: new Map(),
      agentPerformance: new Map(),
      alerts: [],
      reports: [],
      lastUpdate: null,
      monitoringInterval: null
    };
    
    console.log(chalk.cyan('📊 进度监控器初始化完成'));
  }
  
  /**
   * 开始监控
   */
  startMonitoring(teamData) {
    console.log(chalk.green('🚀 开始实时进度监控'));
    
    // 初始化监控数据
    this.initializeMetrics(teamData);
    
    // 启动定时监控
    this.state.monitoringInterval = setInterval(() => {
      this.updateMetrics();
      this.checkAlerts();
      this.emit('metricsUpdate', this.getCurrentMetrics());
    }, this.config.refreshInterval);
    
    // 启动定期报告
    if (this.config.reporting.enabled) {
      setInterval(() => {
        this.generateReport();
      }, this.config.reporting.interval);
    }
    
    return this;
  }
  
  /**
   * 初始化指标
   */
  initializeMetrics(teamData) {
    const { agents = [], tasks = [] } = teamData;
    
    // 初始化agent性能指标
    agents.forEach(agent => {
      this.state.agentPerformance.set(agent.id, {
        id: agent.id,
        name: agent.name || agent.id,
        tasksCompleted: 0,
        tasksFailed: 0,
        totalTime: 0,
        avgTime: 0,
        efficiency: 1.0,
        lastActive: moment().toISOString(),
        status: 'idle'
      });
    });
    
    // 初始化任务进度
    tasks.forEach(task => {
      this.state.taskProgress.set(task.id, {
        id: task.id,
        title: task.title,
        status: task.status || 'pending',
        progress: 0,
        assignedTo: task.assignedTo || null,
        startTime: null,
        endTime: null,
        estimatedTime: task.estimatedTime || null,
        actualTime: null
      });
    });
    
    // 初始化团队指标
    this.state.teamMetrics.set('overall', {
      totalTasks: tasks.length,
      completedTasks: 0,
      failedTasks: 0,
      inProgressTasks: 0,
      pendingTasks: tasks.length,
      teamEfficiency: 1.0,
      avgTaskTime: 0,
      lastUpdated: moment().toISOString()
    });
    
    this.state.lastUpdate = moment().toISOString();
  }
  
  /**
   * 更新指标
   */
  updateMetrics() {
    const now = moment();
    
    // 更新团队指标
    const overall = this.state.teamMetrics.get('overall');
    if (overall) {
      overall.lastUpdated = now.toISOString();
      
      // 计算进度百分比
      const total = overall.totalTasks || 1;
      const completed = overall.completedTasks || 0;
      overall.progressPercentage = Math.round((completed / total) * 100);
      
      this.state.teamMetrics.set('overall', overall);
    }
    
    this.state.lastUpdate = now.toISOString();
    this.emit('metricsUpdated', { timestamp: now.toISOString() });
  }
  
  /**
   * 更新任务进度
   */
  updateTaskProgress(taskId, progressData) {
    const task = this.state.taskProgress.get(taskId);
    if (!task) {
      console.log(chalk.yellow(`⚠️  任务 ${taskId} 未找到`));
      return false;
    }
    
    // 更新任务数据
    Object.assign(task, progressData);
    task.lastUpdated = moment().toISOString();
    
    // 如果任务完成
    if (progressData.status === 'completed' && !task.endTime) {
      task.endTime = moment().toISOString();
      task.progress = 100;
      
      // 更新团队指标
      const overall = this.state.teamMetrics.get('overall');
      overall.completedTasks = (overall.completedTasks || 0) + 1;
      overall.inProgressTasks = Math.max(0, (overall.inProgressTasks || 0) - 1);
      this.state.teamMetrics.set('overall', overall);
      
      // 更新agent性能
      if (task.assignedTo) {
        this.updateAgentPerformance(task.assignedTo, task);
      }
      
      this.emit('taskCompleted', task);
    }
    // 如果任务失败
    else if (progressData.status === 'failed') {
      task.endTime = moment().toISOString();
      
      const overall = this.state.teamMetrics.get('overall');
      overall.failedTasks = (overall.failedTasks || 0) + 1;
      overall.inProgressTasks = Math.max(0, (overall.inProgressTasks || 0) - 1);
      this.state.teamMetrics.set('overall', overall);
      
      this.emit('taskFailed', task);
    }
    // 如果任务开始
    else if (progressData.status === 'in-progress' && !task.startTime) {
      task.startTime = moment().toISOString();
      
      const overall = this.state.teamMetrics.get('overall');
      overall.inProgressTasks = (overall.inProgressTasks || 0) + 1;
      overall.pendingTasks = Math.max(0, (overall.pendingTasks || 0) - 1);
      this.state.teamMetrics.set('overall', overall);
      
      this.emit('taskStarted', task);
    }
    
    this.state.taskProgress.set(taskId, task);
    this.updateMetrics();
    
    return true;
  }
  
  /**
   * 更新agent性能
   */
  updateAgentPerformance(agentId, task) {
    const agent = this.state.agentPerformance.get(agentId);
    if (!agent) {
      console.log(chalk.yellow(`⚠️  Agent ${agentId} 未找到`));
      return false;
    }
    
    if (task.status === 'completed') {
      agent.tasksCompleted = (agent.tasksCompleted || 0) + 1;
      
      // 计算任务时间
      if (task.startTime && task.endTime) {
        const start = moment(task.startTime);
        const end = moment(task.endTime);
        const duration = end.diff(start, 'seconds');
        
        agent.totalTime = (agent.totalTime || 0) + duration;
        agent.avgTime = agent.totalTime / agent.tasksCompleted;
        
        // 计算效率（基于预估时间）
        if (task.estimatedTime) {
          const estimatedSeconds = this.parseTimeToSeconds(task.estimatedTime);
          if (estimatedSeconds > 0) {
            agent.efficiency = estimatedSeconds / duration;
          }
        }
      }
    } else if (task.status === 'failed') {
      agent.tasksFailed = (agent.tasksFailed || 0) + 1;
    }
    
    agent.lastActive = moment().toISOString();
    agent.status = 'active';
    
    this.state.agentPerformance.set(agentId, agent);
    return true;
  }
  
  /**
   * 检查警报
   */
  checkAlerts() {
    const alerts = [];
    const now = moment();
    
    // 检查卡住的任务
    if (this.config.alerts.onStuck) {
      this.state.taskProgress.forEach((task, taskId) => {
        if (task.status === 'in-progress' && task.startTime) {
          const start = moment(task.startTime);
          const duration = now.diff(start, 'minutes');
          
          // 如果任务超过1小时没有进展
          if (duration > 60) {
            alerts.push({
              type: 'task-stuck',
              taskId: taskId,
              taskTitle: task.title,
              duration: `${duration}分钟`,
              message: `任务 "${task.title}" 已进行 ${duration} 分钟，可能卡住`
            });
          }
        }
      });
    }
    
    // 检查低性能agent
    if (this.config.alerts.onLowPerformance) {
      this.state.agentPerformance.forEach((agent, agentId) => {
        if (agent.efficiency < 0.5 && agent.tasksCompleted > 0) {
          alerts.push({
            type: 'low-performance',
            agentId: agentId,
            agentName: agent.name,
            efficiency: agent.efficiency.toFixed(2),
            message: `Agent "${agent.name}" 效率较低: ${(agent.efficiency * 100).toFixed(1)}%`
          });
        }
      });
    }
    
    // 触发警报
    if (alerts.length > 0) {
      alerts.forEach(alert => {
        this.state.alerts.push({
          ...alert,
          timestamp: now.toISOString(),
          acknowledged: false
        });
        
        this.emit('alert', alert);
      });
    }
  }
  
  /**
   * 生成报告
   */
  generateReport() {
    const report = {
      timestamp: moment().toISOString(),
      teamMetrics: this.getTeamMetrics(),
      agentPerformance: this.getAgentPerformance(),
      taskProgress: this.getTaskProgressSummary(),
      alerts: this.state.alerts.slice(-10), // 最近10个警报
      recommendations: this.generateRecommendations()
    };
    
    this.state.reports.push(report);
    
    // 根据配置格式输出报告
    if (this.config.reporting.format === 'console') {
      this.printConsoleReport(report);
    }
    
    this.emit('reportGenerated', report);
    return report;
  }
  
  /**
   * 打印控制台报告
   */
  printConsoleReport(report) {
    console.log(chalk.cyan('\n📈 === 团队进度报告 ==='));
    console.log(chalk.gray(`生成时间: ${moment(report.timestamp).format('YYYY-MM-DD HH:mm:ss')}`));
    
    const team = report.teamMetrics;
    console.log(chalk.green(`\n🏆 团队进度: ${team.progressPercentage || 0}%`));
    console.log(chalk.gray(`  已完成: ${team.completedTasks || 0}/${team.totalTasks || 0}`));
    console.log(chalk.blue(`  进行中: ${team.inProgressTasks || 0}`));
    console.log(chalk.yellow(`  待处理: ${team.pendingTasks || 0}`));
    console.log(chalk.red(`  失败: ${team.failedTasks || 0}`));
    
    if (report.alerts.length > 0) {
      console.log(chalk.yellow('\n⚠️  警报:'));
      report.alerts.forEach(alert => {
        console.log(chalk.yellow(`  • ${alert.message}`));
      });
    }
    
    if (report.recommendations.length > 0) {
      console.log(chalk.blue('\n💡 建议:'));
      report.recommendations.forEach(rec => {
        console.log(chalk.blue(`  • ${rec}`));
      });
    }
    
    console.log(chalk.cyan('================================\n'));
  }
  
  /**
   * 生成建议
   */
  generateRecommendations() {
    const recommendations = [];
    const team = this.state.teamMetrics.get('overall');
    
    if (!team) return recommendations;
    
    // 检查进度
    const progress = team.progressPercentage || 0;
    if (progress < 30) {
      recommendations.push('团队进度较慢，考虑增加资源或重新分配任务');
    }
    
    // 检查失败率
    const failureRate = (team.failedTasks || 0) / (team.totalTasks || 1);
    if (failureRate > 0.2) {
      recommendations.push('任务失败率较高，需要检查任务分配和agent能力匹配');
    }
    
    // 检查负载均衡
    const agentLoads = [];
    this.state.agentPerformance.forEach(agent => {
      const load = (agent.tasksCompleted || 0) + (agent.tasksFailed || 0);
      agentLoads.push(load);
    });
    
    if (agentLoads.length > 1) {
      const maxLoad = Math.max(...agentLoads);
      const minLoad = Math.min(...agentLoads);
      const imbalance = maxLoad - minLoad;
      
      if (imbalance > 3) {
        recommendations.push('Agent负载不均衡，建议重新分配任务');
      }
    }
    
    return recommendations;
  }
  
  /**
   * 获取当前指标
   */
  getCurrentMetrics() {
    return {
      teamMetrics: this.getTeamMetrics(),
      agentPerformance: Array.from(this.state.agentPerformance.values()),
      taskProgress: Array.from(this.state.taskProgress.values()),
      lastUpdate: this.state.lastUpdate,
      activeAlerts: this.state.alerts.filter(a => !a.acknowledged).length
    };
  }
  
  /**
   * 获取团队指标
   */
  getTeamMetrics() {
    const team = this.state.teamMetrics.get('overall') || {};
    return {
      ...team,
      progressPercentage: team.progressPercentage || 0
    };
  }
  
  /**
   * 获取agent性能
   */
  getAgentPerformance() {
    return Array.from(this.state.agentPerformance.values()).map(agent => ({
      ...agent,
      efficiency: agent.efficiency ? agent.efficiency.toFixed(2) : '1.00'
    }));
  }
  
  /**
   * 获取任务进度摘要
   */
  getTaskProgressSummary() {
    const tasks = Array.from(this.state.taskProgress.values());
    const summary = {
      total: tasks.length,
      byStatus: {
        completed: tasks.filter(t => t.status === 'completed').length,
        'in-progress': tasks.filter(t => t.status === 'in-progress').length,
        pending: tasks.filter(t => t.status === 'pending').length,
        failed: tasks.filter(t => t.status === 'failed').length
      },
      avgProgress: tasks.reduce((sum, t) => sum + (t.progress || 0), 0) / (tasks.length || 1)
    };
    
    return summary;
  }
  
  /**
   * 停止监控
   */
  stopMonitoring() {
    if (this.state.monitoringInterval) {
      clearInterval(this.state.monitoringInterval);
      this.state.monitoringInterval = null;
      console.log(chalk.cyan('🛑 进度监控已停止'));
    }
  }
  
  /**
   * 解析时间字符串为秒数
   */
  parseTimeToSeconds(timeStr) {
    if (!timeStr) return 0;
    
    const match = timeStr.match(/(\d+)\s*(h|hour|hours|m|min|minute|minutes|s|sec|second|seconds)/i);
    if (!match) return 3600; // 默认1小时
    
    const value = parseInt(match[1]);
    const unit = match[2].toLowerCase();
    
    switch (unit) {
      case 'h':
      case 'hour':
      case 'hours':
        return value * 3600;
      case 'm':
      case 'min':
      case 'minute':
      case 'minutes':
        return value * 60;
      case 's':
      case 'sec':
      case 'second':
      case 'seconds':
        return value;
      default:
        return 3600;
    }
  }
  
  /**
   * 获取可视化数据
   */
  getVisualizationData() {
    const team = this.getTeamMetrics();
    const agents = this.getAgentPerformance();
    const tasks = this.getTaskProgressSummary();
    
    return {
      teamProgress: team.progressPercentage,
      agentPerformance: agents.map(a => ({
        name: a.name,
        efficiency: parseFloat(a.efficiency),
        tasksCompleted: a.tasksCompleted
      })),
      taskDistribution: tasks.byStatus,
      recentAlerts: this.state.alerts.slice(-5)
    };
  }
}

module.exports = ProgressMonitor;

// 命令行接口
if (require.main === module) {
  const monitor = new ProgressMonitor();
  
  // 示例数据
  const exampleTeam = {
    agents: [
      { id: 'agent1', name: '前端开发' },
      { id: 'agent2', name: '后端开发' },
      { id: 'agent3', name: '测试' }
    ],
    tasks: [
      { id: 'task1', title: 'UI设计', estimatedTime: '2h' },
      { id: 'task2', title: 'API开发', estimatedTime: '4h' },
      { id: 'task3', title: '单元测试', estimatedTime: '1h' }
    ]
