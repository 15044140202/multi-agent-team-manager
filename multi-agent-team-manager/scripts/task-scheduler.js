#!/usr/bin/env node

/**
 * Task Scheduler - 智能任务调度�? * 基于agent能力、负载和任务依赖关系的智能调度算�? */

const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');
const moment = require('moment');

class TaskScheduler extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      algorithm: 'weighted_round_robin', // weighted_round_robin, priority_based, skill_based
      loadBalancing: true,
      priorityBoost: true,
      maxRetries: 3,
      timeout: 3600000, // 1小时
      checkInterval: 30000, // 30�?      fairness: {
        enabled: true,
        maxTasksPerAgent: 5,
        minTasksPerAgent: 1
      }
    });
    
    this.state = {
      agents: new Map(),
      tasks: new Map(),
      scheduleHistory: [],
      performanceMetrics: {
        totalScheduled: 0,
        successfulSchedules: 0,
        failedSchedules: 0,
        avgScheduleTime: 0,
        loadImbalance: 0
      },
      lastScheduleTime: null
    };
    
    console.log(chalk.cyan(`📅 任务调度器初始化: ${this.config.algorithm} 算法`));
  }
  
  /**
   * 注册Agent
   */
  registerAgent(agent) {
    const agentData = {
      id: agent.id,
      name: agent.name,
      skills: agent.skills || [],
      capacity: agent.capacity || 1.0, // 0.0-1.0
      currentLoad: 0,
      assignedTasks: new Set(),
      performance: {
        tasksCompleted: 0,
        tasksFailed: 0,
        avgCompletionTime: 0,
        skillMatchRate: 0
      },
      metadata: agent.metadata || {}
    };
    
    this.state.agents.set(agent.id, agentData);
    
    this.log('info', `Agent注册: ${agent.name}`, { 
      skills: agentData.skills.length,
      capacity: agentData.capacity 
    });
    
    this.emit('agent_registered', agentData);
    
    return agentData;
  }
  
  /**
   * 注销Agent
   */
  unregisterAgent(agentId, reason = '手动注销') {
    if (!this.state.agents.has(agentId)) {
      throw new Error(`Agent未注�? ${agentId}`);
    }
    
    const agent = this.state.agents.get(agentId);
    
    // 重新分配该agent的任�?    for (const taskId of agent.assignedTasks) {
      const task = this.state.tasks.get(taskId);
      if (task && task.status === 'assigned') {
        this.rescheduleTask(taskId, `Agent注销: ${reason}`);
      }
    }
    
    this.state.agents.delete(agentId);
    
    this.log('info', `Agent注销: ${agent.name}`, { reason });
    this.emit('agent_unregistered', { agent, reason });
    
    return true;
  }
  
  /**
   * 添加任务
   */
  addTask(task) {
    const taskData = {
      id: task.id,
      title: task.title,
      description: task.description || '',
      priority: task.priority || 'medium',
      status: 'pending',
      createdAt: Date.now(),
      dependencies: task.dependencies || [],
      requiredSkills: task.requiredSkills || [],
      estimatedTime: task.estimatedTime || 1800000, // 30分钟
      deadline: task.deadline || null,
      metadata: task.metadata || {},
      assignmentHistory: []
    };
    
    this.state.tasks.set(task.id, taskData);
    
    this.log('info', `任务添加: ${task.title}`, { 
      priority: taskData.priority,
      dependencies: taskData.dependencies.length 
    });
    
    this.emit('task_added', taskData);
    
    return taskData;
  }
  
  /**
   * 智能调度任务
   */
  async scheduleTask(taskId) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存�? ${taskId}`);
    }
    
    if (task.status !== 'pending') {
      throw new Error(`任务状态不是pending: ${task.status}`);
    }
    
    // 检查依赖关�?    const unmetDependencies = await this.checkDependencies(task);
    if (unmetDependencies.length > 0) {
      this.log('warn', `任务依赖未满�? ${task.title}`, { unmetDependencies });
      task.status = 'blocked';
      return { scheduled: false, reason: 'dependencies_unmet', unmetDependencies };
    }
    
    // 选择调度算法
    let agentId;
    switch (this.config.algorithm) {
      case 'weighted_round_robin':
        agentId = await this.weightedRoundRobin(task);
        break;
      case 'priority_based':
        agentId = await this.priorityBasedScheduling(task);
        break;
      case 'skill_based':
        agentId = await this.skillBasedScheduling(task);
        break;
      default:
        agentId = await this.weightedRoundRobin(task);
    }
    
    if (!agentId) {
      this.log('warn', `没有合适的Agent分配任务: ${task.title}`);
      task.status = 'unassigned';
      return { scheduled: false, reason: 'no_suitable_agent' };
    }
    
    // 分配任务
    const agent = this.state.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent不存�? ${agentId}`);
    }
    
    // 更新任务状�?    task.status = 'assigned';
    task.assignee = agentId;
    task.assignedAt = Date.now();
    task.assignmentHistory.push({
      agentId,
      timestamp: Date.now(),
      algorithm: this.config.algorithm
    });
    
    // 更新Agent状�?    agent.assignedTasks.add(taskId);
    agent.currentLoad = this.calculateAgentLoad(agent);
    
    // 记录调度历史
    const scheduleRecord = {
      taskId,
      agentId,
      timestamp: Date.now(),
      algorithm: this.config.algorithm,
      priority: task.priority,
      loadBefore: agent.currentLoad - (task.estimatedTime / 3600000), // 小时为单�?      loadAfter: agent.currentLoad
    };
    
    this.state.scheduleHistory.push(scheduleRecord);
    
    // 更新性能指标
    this.updatePerformanceMetrics();
    
    this.log('info', `任务调度成功: ${task.title} -> ${agent.name}`, {
      algorithm: this.config.algorithm,
      priority: task.priority,
      load: agent.currentLoad.toFixed(2)
    });
    
    this.emit('task_scheduled', { task, agent, scheduleRecord });
    
    return {
      scheduled: true,
      taskId,
      agentId,
      agentName: agent.name,
      algorithm: this.config.algorithm,
      load: agent.currentLoad
    };
  }
  
  /**
   * 加权轮询调度算法
   */
  async weightedRoundRobin(task) {
    const availableAgents = Array.from(this.state.agents.values())
      .filter(agent => {
        // 检查Agent是否可用
        if (agent.currentLoad >= agent.capacity) {
          return false;
        }
        
        // 检查公平性限�?        if (this.config.fairness.enabled) {
          if (agent.assignedTasks.size >= this.config.fairness.maxTasksPerAgent) {
            return false;
          }
        }
        
        // 检查技能匹�?        if (task.requiredSkills.length > 0) {
          const matchedSkills = _.intersection(agent.skills, task.requiredSkills);
          if (matchedSkills.length === 0) {
            return false;
          }
        }
        
        return true;
      });
    
    if (availableAgents.length === 0) {
      return null;
    }
    
    // 计算权重
    const weightedAgents = availableAgents.map(agent => {
      let weight = 1.0;
      
      // 基于负载的权重（负载越低，权重越高）
      const loadFactor = 1 - (agent.currentLoad / agent.capacity);
      weight *= loadFactor;
      
      // 基于技能匹配的权重
      if (task.requiredSkills.length > 0) {
        const skillMatchRate = _.intersection(agent.skills, task.requiredSkills).length / task.requiredSkills.length;
        weight *= (0.5 + skillMatchRate * 0.5); // 0.5-1.0
      }
      
      // 基于性能的权�?      const successRate = agent.performance.tasksCompleted / 
        Math.max(agent.performance.tasksCompleted + agent.performance.tasksFailed, 1);
      weight *= (0.7 + successRate * 0.3); // 0.7-1.0
      
      // 优先级提�?      if (this.config.priorityBoost && task.priority === 'high') {
        weight *= 1.5;
      }
      
      return { agent, weight };
    });
    
    // 按权重排�?    weightedAgents.sort((a, b) => b.weight - a.weight);
    
    // 选择权重最高的Agent
    return weightedAgents[0].agent.id;
  }
  
  /**
   * 基于优先级的调度算法
   */
  async priorityBasedScheduling(task) {
    // 高优先级任务分配给性能最好的Agent
    const availableAgents = Array.from(this.state.agents.values())
      .filter(agent => agent.currentLoad < agent.capacity);
    
    if (availableAgents.length === 0) {
      return null;
    }
    
    // 根据任务优先级选择策略
    if (task.priority === 'high' || task.priority === 'critical') {
      // 高优先级任务：选择性能最好的Agent
      const sortedAgents = availableAgents.sort((a, b) => {
        const aSuccessRate = a.performance.tasksCompleted / 
          Math.max(a.performance.tasksCompleted + a.performance.tasksFailed, 1);
        const bSuccessRate = b.performance.tasksCompleted / 
          Math.max(b.performance.tasksCompleted + b.performance.tasksFailed, 1);
        
        return bSuccessRate - aSuccessRate;
      });
      
      return sortedAgents[0].id;
    } else {
      // 普通优先级任务：使用加权轮�?      return this.weightedRoundRobin(task);
    }
  }
  
  /**
   * 基于技能的调度算法
   */
  async skillBasedScheduling(task) {
    if (task.requiredSkills.length === 0) {
      // 没有技能要求，使用加权轮询
      return this.weightedRoundRobin(task);
    }
    
    const availableAgents = Array.from(this.state.agents.values())
      .filter(agent => {
        if (agent.currentLoad >= agent.capacity) {
          return false;
        }
        
        // 必须至少匹配一个所需技�?        const matchedSkills = _.intersection(agent.skills, task.requiredSkills);
        return matchedSkills.length > 0;
      });
    
    if (availableAgents.length === 0) {
      return null;
    }
    
    // 按技能匹配度排序
    const sortedAgents = availableAgents.sort((a, b) => {
      const aMatchRate = _.intersection(a.skills, task.requiredSkills).length / task.requiredSkills.length;
      const bMatchRate = _.intersection(b.skills, task.requiredSkills).length / task.requiredSkills.length;
      
      if (bMatchRate !== aMatchRate) {
        return bMatchRate - aMatchRate;
      }
      
      // 匹配度相同时，按负载排序
      return a.currentLoad - b.currentLoad;
    });
    
    return sortedAgents[0].id;
  }
  
  /**
   * 检查任务依�?   */
  async checkDependencies(task) {
    const unmetDependencies = [];
    
    for (const depTaskId of task.dependencies) {
      const depTask = this.state.tasks.get(depTaskId);
      if (!depTask) {
        unmetDependencies.push({ taskId: depTaskId, reason: 'task_not_found' });
      } else if (depTask.status !== 'completed') {
        unmetDependencies.push({ 
          taskId: depTaskId, 
          reason: 'task_not_completed',
          status: depTask.status 
        });
      }
    }
    
    return unmetDependencies;
  }
  
  /**
   * 重新调度任务
   */
  async rescheduleTask(taskId, reason) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存�? ${taskId}`);
    }
    
    // 如果任务已分配，释放Agent
    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent) {
        agent.assignedTasks.delete(taskId);
        agent.currentLoad = this.calculateAgentLoad(agent);
      }
    }
    
    // 重置任务状�?    const oldAssignee = task.assignee;
    task.assignee = null;
    task.status = 'pending';
    task.rescheduleCount = (task.rescheduleCount || 0) + 1;
    task.rescheduleReasons = task.rescheduleReasons || [];
    task.rescheduleReasons.push({ reason, timestamp: Date.now() });
    
    this.log('info', `任务重新调度: ${task.title}`, { 
      reason,
      oldAssignee,
      rescheduleCount: task.rescheduleCount 
    });
    
    this.emit('task_rescheduled', { task, reason, oldAssignee });
    
    // 重新调度
    if (task.rescheduleCount <= this.config.maxRetries) {
      return this.scheduleTask(taskId);
    } else {
      task.status = 'failed';
      this.log('error', `任务达到最大重试次�? ${task.title}`, { 
        maxRetries: this.config.maxRetries 
      });
      return { scheduled: false, reason: 'max_retries_exceeded' };
    }
  }
  
  /**
   * 计算Agent负载
   */
  calculateAgentLoad(agent) {
    let totalLoad = 0;
    
    for (const taskId of agent.assignedTasks) {
      const task = this.state.tasks.get(taskId);
      if (task && task.status === 'assigned') {
        // 以小时为单位估算负载
        totalLoad += (task.estimatedTime || 1800000) / 3600000;
      }
    }
    
    return totalLoad;
  }
  
  /**
   * 更新性能指标
   */
  updatePerformanceMetrics() {
    const metrics = this.state.performanceMetrics;
    
    metrics.totalScheduled++;
    
    // 计算负载不均衡度
    const loads = Array.from(this.state.agents.values()).map(a => a.currentLoad);
    if (loads.length > 1) {
      const avgLoad = _.mean(loads);
      const variance = _.sum(loads.map(l => Math.pow(l - avgLoad, 2))) / loads.length;
      metrics.loadImbalance = Math.sqrt(variance);
    }
    
    this.state.lastScheduleTime = Date.now();
  }
  
  /**
   * 获取调度统计
   */
  getSchedulingStats() {
    const agents = Array.from(this.state.agents.values());
    const tasks = Array.from(this.state.tasks.values());
    
    return {
      agents: {
        total: agents.length,
        byLoad: _.groupBy(agents, a => {
          if (a.currentLoad < 0.3) return 'low';
          if (a.currentLoad < 0.7) return 'medium';
          return 'high';
        }),
        avgLoad: _.mean(agents.map(a => a.currentLoad)),
        maxLoad: _.max(agents.map(a => a.currentLoad)),
        minLoad: _.min(agents.map(a => a.currentLoad))
      },
      tasks: {
        total: tasks.length,
        byStatus: _.countBy(tasks, 'status'),
        byPriority: _.countBy(tasks, 'priority'),
        pending: tasks.filter(t => t.status === 'pending').length,
        assigned: tasks.filter(t => t.status === 'assigned').length,
        blocked: tasks.filter(t => t.status === 'blocked').length
      },
      performance: this.state.performanceMetrics,
      scheduleHistory: {
        total: this.state.scheduleHistory.length,
        last24h: this.state.scheduleHistory.filter(
          s => Date.now() - s.timestamp < 24 * 3600000
        ).length
      }
    };
  }
  
  /**
   * 获取负载均衡建议
   */
  getLoadBalancingSuggestions() {
    const agents = Array.from(this.state.agents.values());
    if (agents.length < 2) {
      return { suggestions: [], imbalance: 0 };
    }
    
    const loads = agents.map(a => a.currentLoad);
    const avgLoad = _.mean(loads);
    const imbalance = this.state.performanceMetrics.loadImbalance;
    
    const suggestions = [];
    
    // 找出负载最高和最低的Agent
    const sortedAgents = [...agents].sort((a, b) => b.currentLoad - a.currentLoad);
    const highestLoadAgent = sortedAgents[0];
    const lowestLoadAgent = sortedAgents[sortedAgents.length - 1];
    
    if (highestLoadAgent.currentLoad - lowestLoadAgent.currentLoad > 0.5) {
      suggestions.push({
        type: 'rebalance',
        message: `考虑将任务从 ${highestLoadAgent.name} 转移�?${lowestLoadAgent.name}`,
        sourceAgent: highestLoadAgent.id,
        targetAgent: lowestLoadAgent.id,
        loadDifference: (highestLoadAgent.currentLoad - lowestLoadAgent.currentLoad).toFixed(2)
      });
    }
    
    // 检查超载Agent
    const overload
    // 检查超载Agent
    const overloadedAgents = agents.filter(a => a.currentLoad > a.capacity);
    for (const agent of overloadedAgents) {
      suggestions.push({
        type: 'overload',
        message: `${agent.name} 超载: ${agent.currentLoad.toFixed(2)} > ${agent.capacity}`,
        agentId: agent.id,
        currentLoad: agent.currentLoad,
        capacity: agent.capacity,
        action: '减少分配任务或提高容�?
      });
    }
    
    // 检查空闲Agent
    const idleAgents = agents.filter(a => a.currentLoad < 0.1);
    if (idleAgents.length > 0 && tasks.filter(t => t.status === 'pending').length > 0) {
      suggestions.push({
        type: 'underutilized',
        message: `${idleAgents.length} 个Agent空闲，有待处理任务`,
        agentIds: idleAgents.map(a => a.id),
        pendingTasks: tasks.filter(t => t.status === 'pending').length,
        action: '立即分配任务给空闲Agent'
      });
    }
    
    return {
      suggestions,
      imbalance: imbalance.toFixed(3),
      avgLoad: avgLoad.toFixed(2),
      timestamp: Date.now()
    };
  }
  
  /**
   * 完成任务
   */
  async completeTask(taskId, result = {}) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存�? ${taskId}`);
    }
    
    if (task.status !== 'assigned') {
      throw new Error(`任务状态不是assigned: ${task.status}`);
    }
    
    // 更新任务状�?    task.status = 'completed';
    task.completedAt = Date.now();
    task.result = result;
    task.actualTime = task.completedAt - task.assignedAt;
    
    // 更新Agent状�?    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent) {
        agent.assignedTasks.delete(taskId);
        agent.currentLoad = this.calculateAgentLoad(agent);
        agent.performance.tasksCompleted++;
        
        // 更新平均完成时间
        const totalTime = agent.performance.avgCompletionTime * (agent.performance.tasksCompleted - 1) + task.actualTime;
        agent.performance.avgCompletionTime = totalTime / agent.performance.tasksCompleted;
        
        // 更新技能匹配率
        if (task.requiredSkills.length > 0) {
          const matchedSkills = _.intersection(agent.skills, task.requiredSkills).length;
          const matchRate = matchedSkills / task.requiredSkills.length;
          agent.performance.skillMatchRate = (
            (agent.performance.skillMatchRate * (agent.performance.tasksCompleted - 1) + matchRate) /
            agent.performance.tasksCompleted
          );
        }
      }
    }
    
    this.log('info', `任务完成: ${task.title}`, {
      assignee: task.assignee,
      actualTime: `${task.actualTime / 1000}s`,
      estimatedTime: `${task.estimatedTime / 1000}s`
    });
    
    this.emit('task_completed', task);
    
    // 检查依赖此任务的其他任�?    await this.checkDependentTasks(taskId);
    
    return task;
  }
  
  /**
   * 任务失败
   */
  async failTask(taskId, error) {
    const task = this.state.tasks.get(taskId);
    if (!task) {
      throw new Error(`任务不存�? ${taskId}`);
    }
    
    task.status = 'failed';
    task.failedAt = Date.now();
    task.error = error;
    
    // 更新Agent状�?    if (task.assignee) {
      const agent = this.state.agents.get(task.assignee);
      if (agent) {
        agent.assignedTasks.delete(taskId);
        agent.currentLoad = this.calculateAgentLoad(agent);
        agent.performance.tasksFailed++;
      }
    }
    
    this.log('error', `任务失败: ${task.title}`, { 
      error: error.message,
      assignee: task.assignee 
    });
    
    this.emit('task_failed', { task, error });
    
    return task;
  }
  
  /**
   * 检查依赖任�?   */
  async checkDependentTasks(completedTaskId) {
    const dependentTasks = Array.from(this.state.tasks.values())
      .filter(task => task.dependencies.includes(completedTaskId) && task.status === 'blocked');
    
    for (const task of dependentTasks) {
      // 检查是否所有依赖都已完�?      const unmetDeps = await this.checkDependencies(task);
      if (unmetDeps.length === 0) {
        task.status = 'pending';
        this.log('info', `依赖任务解除阻塞: ${task.title}`);
        this.emit('task_unblocked', task);
        
        // 尝试调度
        await this.scheduleTask(task.id);
      }
    }
  }
  
  /**
   * 启动调度监控
   */
  startMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
    }
    
    this.monitoringInterval = setInterval(() => {
      this.performMonitoring();
    }, this.config.checkInterval);
    
    this.log('info', '调度监控启动', { interval: this.config.checkInterval });
  }
  
  /**
   * 执行监控
   */
  async performMonitoring() {
    try {
      // 检查超时任�?      await this.checkTimeoutTasks();
      
      // 检查负载均�?      if (this.config.loadBalancing) {
        await this.checkLoadBalancing();
      }
      
      // 生成监控报告
      const report = this.generateMonitoringReport();
      this.emit('monitoring_report', report);
      
    } catch (error) {
      this.log('error', '监控执行失败', { error: error.message });
    }
  }
  
  /**
   * 检查超时任�?   */
  async checkTimeoutTasks() {
    const now = Date.now();
    const timeoutTasks = Array.from(this.state.tasks.values())
      .filter(task => {
        if (task.status !== 'assigned') return false;
        if (!task.assignedAt) return false;
        return (now - task.assignedAt) > this.config.timeout;
      });
    
    for (const task of timeoutTasks) {
      this.log('warn', `任务超时: ${task.title}`, {
        assignedAt: new Date(task.assignedAt).toISOString(),
        elapsed: `${(now - task.assignedAt) / 1000}s`,
        timeout: `${this.config.timeout / 1000}s`
      });
      
      await this.rescheduleTask(task.id, '任务执行超时');
    }
  }
  
  /**
   * 检查负载均�?   */
  async checkLoadBalancing() {
    const suggestions = this.getLoadBalancingSuggestions();
    
    if (suggestions.suggestions.length > 0) {
      this.log('info', '负载均衡检�?, {
        imbalance: suggestions.imbalance,
        suggestions: suggestions.suggestions.length
      });
      
      // 执行负载均衡建议
      for (const suggestion of suggestions.suggestions) {
        if (suggestion.type === 'rebalance' && suggestion.sourceAgent && suggestion.targetAgent) {
          // 找到源Agent的一个任务转移到目标Agent
          const sourceAgent = this.state.agents.get(suggestion.sourceAgent);
          if (sourceAgent && sourceAgent.assignedTasks.size > 0) {
            const taskId = Array.from(sourceAgent.assignedTasks)[0];
            await this.rescheduleTask(taskId, `负载均衡: ${suggestion.message}`);
          }
        }
      }
    }
  }
  
  /**
   * 生成监控报告
   */
  generateMonitoringReport() {
    const stats = this.getSchedulingStats();
    const suggestions = this.getLoadBalancingSuggestions();
    
    return {
      timestamp: Date.now(),
      stats,
      suggestions,
      health: {
        agents: stats.agents.total > 0 ? 'healthy' : 'warning',
        tasks: stats.tasks.pending < 10 ? 'healthy' : 'warning',
        load: stats.agents.avgLoad < 0.8 ? 'healthy' : 'warning',
        imbalance: parseFloat(suggestions.imbalance) < 0.3 ? 'healthy' : 'warning'
      },
      recommendations: suggestions.suggestions.map(s => ({
        type: s.type,
        message: s.message,
        priority: s.type === 'overload' ? 'high' : 'medium'
      }))
    };
  }
  
  /**
   * 停止调度监控
   */
  stopMonitoring() {
    if (this.monitoringInterval) {
      clearInterval(this.monitoringInterval);
      this.monitoringInterval = null;
      this.log('info', '调度监控停止');
    }
  }
  
  /**
   * 清理资源
   */
  cleanup() {
    this.stopMonitoring();
    this.removeAllListeners();
    this.log('info', '调度器清理完�?);
  }
  
  /**
   * 记录日志
   */
  log(level, message, data = {}) {
    const timestamp = moment().format('YYYY-MM-DD HH:mm:ss');
    
    if (level === 'error') {
      console.error(chalk.red(`[${timestamp}] ${message}`));
    } else if (level === 'warn') {
      console.warn(chalk.yellow(`[${timestamp}] ${message}`));
    } else {
      console.log(chalk.gray(`[${timestamp}] ${message}`));
    }
    
    this.emit('log', { timestamp, level, message, data });
  }
}

/**
 * 命令行接�? */
if (require.main === module) {
  const argv = require('yargs/yargs')(process.argv.slice(2))
    .command('stats', '查看调度统计')
    .command('suggest', '获取负载均衡建议')
    .command('monitor', '启动监控')
    .command('stop', '停止监控')
    .help()
    .argv;
  
  const command = argv._[0];
  
  if (!command) {
    console.log(chalk.cyan('📅 Task Scheduler - 智能任务调度�?));
    console.log(chalk.gray('使用 --help 查看可用命令'));
    process.exit(0);
  }
  
  const scheduler = new TaskScheduler();
  
  try {
    switch (command) {
      case 'stats':
        const stats = scheduler.getSchedulingStats();
        console.log(chalk.cyan('📊 调度统计'));
        console.log(JSON.stringify(stats, null, 2));
        break;
        
      case 'suggest':
        const suggestions = scheduler.getLoadBalancingSuggestions();
        console.log(chalk.cyan('💡 负载均衡建议'));
        console.log(JSON.stringify(suggestions, null, 2));
        break;
        
      case 'monitor':
        scheduler.startMonitoring();
        console.log(chalk.green('�?监控已启�?));
        break;
        
      case 'stop':
        scheduler.stopMonitoring();
        console.log(chalk.green('�?监控已停�?));
        break;
        
      default:
        console.log(chalk.red(`未知命令: ${command}`));
        process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`命令执行失败: ${error.message}`));
    process.exit(1);
  } finally {
    scheduler.cleanup();
  }
}

module.exports = TaskScheduler;
