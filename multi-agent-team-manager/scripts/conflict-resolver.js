#!/usr/bin/env node

/**
 * Conflict Resolver - 冲突检测和解决系统
 * 检测和解决agent间的冲突，确保团队协作顺畅
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');

class ConflictResolver extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      detection: {
        enabled: true,
        checkInterval: 30000, // 30秒检查一次
        types: ['resource', 'task', 'communication', 'priority']
      },
      resolution: {
        autoResolve: true,
        strategies: ['reassign', 'split', 'prioritize', 'mediate'],
        defaultStrategy: 'reassign'
      },
      notification: {
        enabled: true,
        channels: ['console', 'manager'],
        threshold: 'medium' // low, medium, high
      },
      logging: {
        enabled: true,
        level: 'info' // debug, info, warn, error
      }
    });
    
    this.state = {
      conflicts: new Map(),
      resolutionHistory: [],
      agentRelationships: new Map(),
      resourceLocks: new Map(),
      detectionInterval: null,
      stats: {
        conflictsDetected: 0,
        conflictsResolved: 0,
        autoResolutions: 0,
        manualResolutions: 0,
        avgResolutionTime: 0
      }
    };
    
    console.log(chalk.cyan('⚖️  冲突解决器初始化完成'));
  }
  
  /**
   * 开始冲突检测
   */
  startDetection() {
    if (this.state.detectionInterval) {
      console.log(chalk.yellow('⚠️  冲突检测已在运行中'));
      return;
    }
    
    console.log(chalk.green('🔍 开始冲突检测'));
    
    this.state.detectionInterval = setInterval(() => {
      this.detectConflicts();
    }, this.config.detection.checkInterval);
    
    return this;
  }
  
  /**
   * 停止冲突检测
   */
  stopDetection() {
    if (this.state.detectionInterval) {
      clearInterval(this.state.detectionInterval);
      this.state.detectionInterval = null;
      console.log(chalk.cyan('🛑 冲突检测已停止'));
    }
  }
  
  /**
   * 检测冲突
   */
  detectConflicts() {
    const detectedConflicts = [];
    
    // 检测资源冲突
    if (this.config.detection.types.includes('resource')) {
      detectedConflicts.push(...this.detectResourceConflicts());
    }
    
    // 检测任务冲突
    if (this.config.detection.types.includes('task')) {
      detectedConflicts.push(...this.detectTaskConflicts());
    }
    
    // 检测通信冲突
    if (this.config.detection.types.includes('communication')) {
      detectedConflicts.push(...this.detectCommunicationConflicts());
    }
    
    // 检测优先级冲突
    if (this.config.detection.types.includes('priority')) {
      detectedConflicts.push(...this.detectPriorityConflicts());
    }
    
    // 处理检测到的冲突
    detectedConflicts.forEach(conflict => {
      this.handleDetectedConflict(conflict);
    });
    
    if (detectedConflicts.length > 0) {
      console.log(chalk.yellow(`⚠️  检测到 ${detectedConflicts.length} 个冲突`));
    }
    
    return detectedConflicts;
  }
  
  /**
   * 检测资源冲突
   */
  detectResourceConflicts() {
    const conflicts = [];
    const resourceUsage = new Map();
    
    // 收集资源使用情况
    this.state.resourceLocks.forEach((lock, resourceId) => {
      if (!resourceUsage.has(resourceId)) {
        resourceUsage.set(resourceId, []);
      }
      resourceUsage.get(resourceId).push(lock);
    });
    
    // 检查冲突
    resourceUsage.forEach((locks, resourceId) => {
      if (locks.length > 1) {
        // 检查是否有真正的冲突（同一时间段的锁）
        const overlappingLocks = this.findOverlappingLocks(locks);
        
        if (overlappingLocks.length > 1) {
          conflicts.push({
            type: 'resource',
            resourceId,
            agents: overlappingLocks.map(lock => lock.agentId),
            description: `多个agent同时请求资源: ${resourceId}`,
            severity: this.calculateConflictSeverity('resource', overlappingLocks.length),
            timestamp: new Date().toISOString(),
            data: {
              locks: overlappingLocks,
              resourceType: this.getResourceType(resourceId)
            }
          });
        }
      }
    });
    
    return conflicts;
  }
  
  /**
   * 检测任务冲突
   */
  detectTaskConflicts() {
    const conflicts = [];
    
    // 这里需要从任务管理器获取任务数据
    // 暂时返回空数组，实际使用时需要集成
    return conflicts;
  }
  
  /**
   * 检测通信冲突
   */
  detectCommunicationConflicts() {
    const conflicts = [];
    
    // 检查agent间的关系
    this.state.agentRelationships.forEach((relationship, pairKey) => {
      const [agent1, agent2] = pairKey.split('-');
      const { communicationCount = 0, lastCommunication, issues = [] } = relationship;
      
      // 检测通信频率异常
      if (lastCommunication) {
        const lastCommTime = new Date(lastCommunication);
        const hoursSinceLastComm = (Date.now() - lastCommTime.getTime()) / (1000 * 60 * 60);
        
        if (hoursSinceLastComm > 24 && communicationCount > 10) {
          // 之前频繁通信，现在长时间无通信
          conflicts.push({
            type: 'communication',
            agents: [agent1, agent2],
            description: `Agent ${agent1} 和 ${agent2} 通信中断`,
            severity: 'medium',
            timestamp: new Date().toISOString(),
            data: {
              hoursSinceLastComm: Math.round(hoursSinceLastComm),
              previousCommunicationCount: communicationCount,
              issues: issues
            }
          });
        }
      }
      
      // 检测通信问题
      if (issues.length > 3) {
        conflicts.push({
          type: 'communication',
          agents: [agent1, agent2],
          description: `Agent ${agent1} 和 ${agent2} 存在多次通信问题`,
          severity: 'high',
          timestamp: new Date().toISOString(),
          data: {
            issueCount: issues.length,
            recentIssues: issues.slice(-3)
          }
        });
      }
    });
    
    return conflicts;
  }
  
  /**
   * 检测优先级冲突
   */
  detectPriorityConflicts() {
    const conflicts = [];
    
    // 这里需要从任务管理器获取优先级数据
    // 暂时返回空数组，实际使用时需要集成
    return conflicts;
  }
  
  /**
   * 处理检测到的冲突
   */
  handleDetectedConflict(conflict) {
    const conflictId = `conflict_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const fullConflict = {
      ...conflict,
      id: conflictId,
      status: 'detected',
      detectedAt: new Date().toISOString(),
      resolvedAt: null,
      resolution: null
    };
    
    this.state.conflicts.set(conflictId, fullConflict);
    this.state.stats.conflictsDetected++;
    
    // 记录日志
    this.logConflict('detected', fullConflict);
    
    // 发送通知
    this.notifyConflict(fullConflict);
    
    // 自动解决（如果启用）
    if (this.config.resolution.autoResolve) {
      this.autoResolveConflict(conflictId);
    }
    
    this.emit('conflictDetected', fullConflict);
    
    return conflictId;
  }
  
  /**
   * 自动解决冲突
   */
  autoResolveConflict(conflictId) {
    const conflict = this.state.conflicts.get(conflictId);
    if (!conflict || conflict.status !== 'detected') {
      return false;
    }
    
    console.log(chalk.blue(`🤖 尝试自动解决冲突: ${conflictId}`));
    
    let resolution = null;
    
    // 根据冲突类型选择解决策略
    switch (conflict.type) {
      case 'resource':
        resolution = this.resolveResourceConflict(conflict);
        break;
      case 'communication':
        resolution = this.resolveCommunicationConflict(conflict);
        break;
      default:
        resolution = this.resolveWithDefaultStrategy(conflict);
    }
    
    if (resolution) {
      this.applyResolution(conflictId, resolution);
      return true;
    }
    
    return false;
  }
  
  /**
   * 解决资源冲突
   */
  resolveResourceConflict(conflict) {
    const { resourceId, agents, data } = conflict;
    
    // 策略1: 重新分配资源
    if (this.config.resolution.strategies.includes('reassign')) {
      // 选择优先级最高的agent获得资源
      const prioritizedAgent = this.prioritizeAgents(agents)[0];
      
      return {
        strategy: 'reassign',
        description: `将资源 ${resourceId} 重新分配给 ${prioritizedAgent}`,
        actions: [
          { type: 'release_resource', resourceId, agents: agents.filter(a => a !== prioritizedAgent) },
          { type: 'assign_resource', resourceId, agent: prioritizedAgent }
        ],
        expectedOutcome: '资源冲突解决，一个agent获得独占访问权'
      };
    }
    
    // 策略2: 分割资源
    if (this.config.resolution.strategies.includes('split')) {
      const resourceType = data.resourceType;
      
      if (resourceType === 'computing' || resourceType === 'network') {
        // 可分割的资源
        return {
          strategy: 'split',
          description: `将资源 ${resourceId} 分割给多个agent使用`,
          actions: [
            { type: 'split_resource', resourceId, agents, splitRatio: 'equal' }
          ],
          expectedOutcome: '资源被分割，多个agent可以同时使用'
        };
      }
    }
    
    return this.resolveWithDefaultStrategy(conflict);
  }
  
  /**
   * 解决通信冲突
   */
  resolveCommunicationConflict(conflict) {
    const { agents, data } = conflict;
    
    // 策略: 调解
    if (this.config.resolution.strategies.includes('mediate')) {
      return {
        strategy: 'mediate',
        description: `调解 ${agents[0]} 和 ${agents[1]} 之间的通信问题`,
        actions: [
          { type: 'initiate_mediation', agents, mediator: 'system' },
          { type: 'clear_communication_issues', agents }
        ],
        expectedOutcome: '通信问题被识别和解决，恢复正常通信'
      };
    }
    
    return this.resolveWithDefaultStrategy(conflict);
  }
  
  /**
   * 使用默认策略解决冲突
   */
  resolveWithDefaultStrategy(conflict) {
    const strategy = this.config.resolution.defaultStrategy;
    
    return {
      strategy,
      description: `使用默认策略 "${strategy}" 解决冲突`,
      actions: [
        { type: `apply_${strategy}`, conflictId: conflict.id }
      ],
      expectedOutcome: `通过 ${strategy} 策略解决冲突`
    };
  }
  
  /**
   * 应用解决方案
   */
  applyResolution(conflictId, resolution) {
    const conflict = this.state.conflicts.get(conflictId);
    if (!conflict) {
      return false;
    }
    
    conflict.status = 'resolved';
    conflict.resolvedAt = new Date().toISOString();
    conflict.resolution = resolution;
    
    this.state.conflicts.set(conflictId, conflict);
    this.state.stats.conflictsResolved++;
    this.state.stats.autoResolutions++;
    
    // 计算解决时间
    const detectedAt = new Date(conflict.detectedAt);
    const resolvedAt = new Date(conflict.resolvedAt);
    const resolutionTime = (resolvedAt - detectedAt) / 1000; // 秒
    
    // 更新平均解决时间
    const totalResolved = this.state.stats.conflictsResolved;
    const currentAvg = this.state.stats.avgResolutionTime;
    this.state.stats.avgResolutionTime = 
      (currentAvg * (totalResolved - 1) + resolutionTime) / totalResolved;
    
    // 记录日志
    this.logConflict('resolved', conflict);
    
    // 发送通知
    this.notifyResolution(conflict);
    
    // 记录解决历史
    this.state.resolutionHistory.push({
      conflictId,
      type: conflict.type,
      strategy: resolution.strategy,
      resolutionTime,
      timestamp: new Date().toISOString()
    });
    
    // 保持历史记录大小
    if (this.state.resolutionHistory.length > 100) {
      this.state.resolutionHistory = this.state.resolutionHistory.slice(-100);
    }
    
    this.emit('conflictResolved', conflict);
    
    console.log(chalk.green(`✅ 冲突解决: ${conflictId} (策略: ${resolution.strategy})`));
    
    return true;
  }
  
  /**
   * 手动解决冲突
   */
  manualResolveConflict(conflictId, resolution) {
    const conflict = this.state.conflicts.get(conflictId);
    if (!conflict || conflict.status !== 'detected') {
      console.log(chalk.red(`❌ 冲突 ${conflictId} 不存在或已解决`));
      return false;
    }
    
    conflict.status = 'resolved';
    conflict.resolvedAt = new Date().toISOString();
    conflict.resolution = resolution;
    conflict.resolvedBy = 'manual';
    
    this.state.conflicts.set(conflictId, conflict);
    this.state.stats.conflictsResolved++;
    this.state.stats.manualResolutions++;
    
    this.logConflict('manually_resolved', conflict);
    this.notifyResolution(conflict);
    
    this.emit('conflictManuallyResolved', conflict);
    
    console.log(chalk.green(`✅ 手动解决冲突: ${conflictId}`));
    
    return true;
  }
  
  /**
   * 记录通信事件
   */
  recordCommunication(agent1, agent2, success = true, details = {}) {
    const pairKey = [agent1, agent2].sort().join('-');
    let relationship = this.state.agentRelationships.get(pairKey) || {
      agents: [agent1, agent2],
      communicationCount: 0,
      successfulCommunications: 0,
      failedCommunications: 0,
      issues: [],
      lastCommunication: null
    };
    
    relationship.communicationCount++;
    relationship.lastCommunication = new Date().toISOString();
    
    if (success) {
      relationship.successfulCommunications++;
    } else {
      relationship.failedCommunications++;
      relationship.issues.push({
        timestamp: new Date().toISOString(),
        details,
        resolved: false
      });
      
      // 保持问题记录大小
      if (relationship.issues.length > 10) {
        relationship.issues = relationship.issues.slice(-10);
      }
    }
    
    this.state.agentRelationships.set(pairKey, relationship);
    
    return relationship;
  }
  
  /**
   * 锁定资源
   */
  lockResource(resourceId, agentId, duration = 300000) { // 默认5分钟
    const lockId = `lock_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const lock = {
      id: lockId,
      resourceId,
      agentId,
      acquiredAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + duration).toISOString(),
      duration
    };
    
    this.state.resourceLocks.set(lockId, lock);
    
    // 设置过期清理
    setTimeout(() => {
      this.releaseResource(lockId);
    }, duration);
    
    return lockId;
  }
  
  /**
   * 释放资源
   */
  releaseResource(lockId) {
    const lock = this.state.resourceLocks.get(lockId);
    if (lock) {
      this.state.resourceLocks.delete(lockId);
      
      this.emit('resourceReleased', {
        lockId,
        resourceId: lock.resourceId,
        agentId: lock.agentId,
        releasedAt: new Date().toISOString()
      });
      
      return true;
    }
    
    return false;
  }
  
  /**
   * 查找重叠的锁
   */
  findOverlappingLocks(locks) {
    const now = new Date();
    const overlapping = [];
    
    locks.forEach(lock => {
      const acquired = new Date(lock.acquiredAt);
      const expires = new Date(lock.expiresAt);
      
      // 检查锁是否在当前时间有效
      if (acquired <= now && expires >= now) {
        overlapping.push(lock);
      }
    });
    
    return overlapping;
  }
  
  /**
   * 计算冲突严重性
   */
  calculateConflictSeverity(type, count) {
    const severityMap = {
      resource: {
        2: 'low',
        3: 'medium',
        4: 'high',
        '5+': 'critical'
      },
      communication: {
        1: 'low',
        2: 'medium',
        3: 'high',
        '4+': 'critical'
      },
      default: {
        1: 'low',
        2: 'medium',
        3: 'high',
        '4+': 'critical'
      }
    };
    
    const map = severityMap[type] || severityMap.default;
    const key = count >= 5 ? '5+' : count.toString();
    
    return map[key] || 'medium';
  }
  
  /**
   * 获取资源类型
   */
  getResourceType(resourceId) {
    // 根据资源ID推断类型
    if (resourceId.includes('cpu') || resourceId.includes('memory') || resourceId.includes