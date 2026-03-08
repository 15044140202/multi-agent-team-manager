    this.emit('file_message', message);
    
    return true;
  }
  
  /**
   * 处理命令消息
   */
  async handleCommandMessage(message) {
    const { command, args, options } = message.content;
    
    // 验证命令权限
    const sender = this.state.agents.get(message.from);
    if (!this.hasCommandPermission(sender, command)) {
      throw new Error(`无权执行命令: ${command}`);
    }
    
    this.log('info', `命令执行: ${command}`, { 
      from: message.from,
      args: args ? args.length : 0 
    });
    
    this.emit('command_message', message);
    
    return true;
  }
  
  /**
   * 处理状态消息
   */
  async handleStatusMessage(message) {
    const { status, details } = message.content;
    
    const agent = this.state.agents.get(message.from);
    if (agent) {
      const oldStatus = agent.status;
      agent.status = status;
      agent.lastSeen = Date.now();
      
      if (details) {
        agent.details = details;
      }
      
      this.log('info', `Agent状态更新: ${agent.name}`, { 
        oldStatus, 
        newStatus: status 
      });
      
      // 广播状态变更
      await this.broadcastToChannel('system', {
        type: 'agent_status_changed',
        agentId: agent.id,
        agentName: agent.name,
        oldStatus,
        newStatus: status,
        timestamp: Date.now()
      }, [agent.id]);
      
      this.emit('status_message', { agent, oldStatus, newStatus: status, message });
    }
    
    return true;
  }
  
  /**
   * 处理帮助请求
   */
  async handleHelpRequest(message) {
    const { taskId, issue, urgency } = message.content;
    
    this.log('info', `帮助请求: ${message.from}`, { taskId, issue, urgency });
    
    // 广播帮助请求给其他Agent
    await this.broadcast({
      from: 'system',
      content: {
        type: 'help_request',
        from: message.from,
        taskId,
        issue,
        urgency: urgency || 'medium',
        timestamp: Date.now()
      }
    }, { exclude: [message.from] });
    
    this.emit('help_request', message);
    
    return true;
  }
  
  /**
   * 处理帮助响应
   */
  async handleHelpResponse(message) {
    const { requestId, offer, availability } = message.content;
    
    this.log('info', `帮助响应: ${message.from}`, { requestId, availability });
    
    // 转发给请求者
    await this.sendMessage({
      type: 'help_offer',
      from: message.from,
      to: message.content.to, // 原始请求者
      content: {
        requestId,
        offer,
        availability,
        responder: message.from,
        timestamp: Date.now()
      }
    });
    
    this.emit('help_response', message);
    
    return true;
  }
  
  /**
   * 处理任务更新
   */
  async handleTaskUpdate(message) {
    const { taskId, progress, status, details } = message.content;
    
    this.log('info', `任务更新: ${taskId}`, { 
      from: message.from,
      progress,
      status 
    });
    
    // 可以转发给相关Agent（如经理、协作者）
    this.emit('task_update', message);
    
    return true;
  }
  
  /**
   * 处理广播消息
   */
  async handleBroadcastMessage(message) {
    // 广播消息直接传递
    this.emit('broadcast_message', message);
    
    return true;
  }
  
  /**
   * 检查命令权限
   */
  hasCommandPermission(agent, command) {
    // 简单的权限检查
    const adminCommands = ['shutdown', 'restart', 'config'];
    const managerCommands = ['assign', 'schedule', 'monitor'];
    
    if (adminCommands.includes(command)) {
      return agent.metadata.role === 'admin';
    }
    
    if (managerCommands.includes(command)) {
      return agent.metadata.role === 'manager' || agent.metadata.role === 'admin';
    }
    
    return true; // 其他命令默认允许
  }
  
  /**
   * 获取在线Agent
   */
  getOnlineAgents() {
    return Array.from(this.state.agents.values())
      .filter(agent => agent.status === 'online');
  }
  
  /**
   * 获取离线Agent
   */
  getOfflineAgents() {
    return Array.from(this.state.agents.values())
      .filter(agent => agent.status !== 'online');
  }
  
  /**
   * 获取Agent统计
   */
  getAgentStats() {
    const agents = Array.from(this.state.agents.values());
    
    return {
      total: agents.length,
      online: agents.filter(a => a.status === 'online').length,
      offline: agents.filter(a => a.status === 'offline').length,
      byRole: _.countBy(agents, a => a.metadata.role || 'unknown'),
      avgSubscriptions: _.mean(agents.map(a => a.subscriptions.size)) || 0
    };
  }
  
  /**
   * 获取通信统计
   */
  getCommunicationStats() {
    const now = Date.now();
    const lastHour = now - 3600000;
    const lastDay = now - 86400000;
    
    const recentMessages = this.state.messages.filter(m => m.timestamp > lastDay);
    
    return {
      overall: this.state.statistics,
      recent: {
        lastHour: this.state.messages.filter(m => m.timestamp > lastHour).length,
        lastDay: recentMessages.length,
        byType: _.countBy(recentMessages, 'type'),
        avgLatency: this.state.statistics.avgLatency
      },
      connections: {
        active: this.state.connections.size,
        totalOpened: this.state.statistics.connectionsOpened,
        totalClosed: this.state.statistics.connectionsClosed
      },
      channels: {
        total: this.state.channels.size,
        byType: _.countBy(Array.from(this.state.channels.values()), 'type'),
        totalSubscriptions: _.sum(Array.from(this.state.channels.values()).map(c => c.subscribers.size))
      },
      groups: {
        total: this.state.groups.size,
        avgMembers: _.mean(Array.from(this.state.groups.values()).map(g => g.members.size)) || 0
      }
    };
  }
  
  /**
   * 启动心跳检测
   */
  startHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    this.heartbeatInterval = setInterval(() => {
      this.performHeartbeat();
    }, this.config.heartbeatInterval);
    
    this.log('info', '心跳检测启动', { interval: this.config.heartbeatInterval });
  }
  
  /**
   * 执行心跳检测
   */
  async performHeartbeat() {
    const onlineAgents = this.getOnlineAgents();
    const now = Date.now();
    
    for (const agent of onlineAgents) {
      // 检查最后活动时间
      if (agent.lastSeen && (now - agent.lastSeen) > this.config.connectionTimeout) {
        this.log('warn', `Agent心跳超时: ${agent.name}`, { 
          lastSeen: new Date(agent.lastSeen).toISOString(),
          elapsed: `${(now - agent.lastSeen) / 1000}s` 
        });
        
        // 标记为离线
        agent.status = 'offline';
        
        this.emit('agent_heartbeat_timeout', agent);
      }
    }
    
    // 发送心跳ping
    await this.broadcast({
      from: 'system',
      content: {
        type: 'heartbeat_ping',
        timestamp: now
      }
    });
    
    this.emit('heartbeat_performed', { timestamp: now, onlineAgents: onlineAgents.length });
  }
  
  /**
   * 停止心跳检测
   */
  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
      this.log('info', '心跳检测停止');
    }
  }
  
  /**
   * 启动通信系统
   */
  async start() {
    if (!this.state.initialized) {
      await this.initialize();
    }
    
    if (this.state.running) {
      this.log('warn', '通信系统已经在运行');
      return true;
    }
    
    try {
      this.log('info', '启动通信系统...');
      
      // 启动心跳检测
      this.startHeartbeat();
      
      this.state.running = true;
      
      this.log('info', '通信系统启动成功');
      this.emit('started', this.getCommunicationStats());
      
      return true;
    } catch (error) {
      this.log('error', '通信系统启动失败', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 停止通信系统
   */
  async stop(reason = '手动停止') {
    if (!this.state.running) {
      this.log('warn', '通信系统已经停止');
      return true;
    }
    
    try {
      this.log('info', '停止通信系统...', { reason });
      
      // 停止心跳检测
      this.stopHeartbeat();
      
      // 断开所有连接
      const onlineAgents = this.getOnlineAgents();
      for (const agent of onlineAgents) {
        await this.disconnectAgent(agent.id, `系统停止: ${reason}`);
      }
      
      this.state.running = false;
      
      this.log('info', '通信系统停止成功');
      this.emit('stopped', { reason, stats: this.getCommunicationStats() });
      
      return true;
    } catch (error) {
      this.log('error', '通信系统停止失败', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 清理资源
   */
  async cleanup() {
    this.log('info', '清理通信系统资源...');
    
    // 停止系统
    if (this.state.running) {
      await this.stop('清理资源');
    }
    
    // 停止心跳
    this.stopHeartbeat();
    
    // 清除所有监听器
    this.removeAllListeners();
    
    this.log('info', '通信系统资源清理完成');
  }
  
  /**
   * 记录日志
   */
  log(level, message, data = {}) {
    const timestamp = moment().format('YYYY-MM-DD HH:mm:ss');
    
    if (!this.config.logging.enabled) return;
    
    if (level === 'error' && this.config.logging.level !== 'none') {
      console.error(chalk.red(`[${timestamp}] ${message}`));
    } else if (level === 'warn' && ['info', 'debug', 'warn'].includes(this.config.logging.level)) {
      console.warn(chalk.yellow(`[${timestamp}] ${message}`));
    } else if (level === 'info' && ['info', 'debug'].includes(this.config.logging.level)) {
      console.log(chalk.gray(`[${timestamp}] ${message}`));
    } else if (level === 'debug' && this.config.logging.level === 'debug') {
      console.log(chalk.blue(`[${timestamp}] ${message}`));
    }
    
    this.emit('log', { timestamp, level, message, data });
  }
}

/**
 * 命令行接口
 */
if (require.main === module) {
  const argv = require('yargs/yargs')(process.argv.slice(2))
    .command('stats', '查看通信统计')
    .command('agents', '查看Agent状态')
    .command('start', '启动通信系统')
    .command('stop', '停止通信系统')
    .command('test', '测试通信功能')
    .help()
    .argv;
  
  const command = argv._[0];
  
  if (!command) {
    console.log(chalk.cyan('📡 Agent通信协调器'));
    console.log(chalk.gray('使用 --help 查看可用命令'));
    process.exit(0);
  }
  
  const communicator = new AgentCommunicator();
  
  try {
    switch (command) {
      case 'stats':
        const stats = communicator.getCommunicationStats();
        console.log(chalk.cyan('📊 通信统计'));
        console.log(JSON.stringify(stats, null, 2));
        break;
        
      case 'agents':
        const agentStats = communicator.getAgentStats();
        console.log(chalk.cyan('👥 Agent状态'));
        console.log(JSON.stringify(agentStats, null, 2));
        break;
        
      case 'start':
        await communicator.start();
        console.log(chalk.green('✅ 通信系统已启动'));
        break;
        
      case 'stop':
        await communicator.stop();
        console.log(chalk.green('✅ 通信系统已停止'));
        break;
        
      case 'test':
        // 测试通信功能
        await communicator.initialize();
        
        // 注册测试Agent
        await communicator.registerAgent({ id: 'test1', name: '测试Agent1' });
        await communicator.registerAgent({ id: 'test2', name: '测试Agent2' });
        
        // 连接Agent
        await communicator.connectAgent('test1', { test: true });
        await communicator.connectAgent('test2', { test: true });
        
        // 发送测试消息
        const result = await communicator.sendMessage({
          from: 'test1',
          to: 'test2',
          type: 'text',
          content: { text: '测试消息' }
        });
        
        console.log(chalk.green('✅ 通信测试完成'));
        console.log(chalk.gray(`结果: ${JSON.stringify(result)}`));
        
        await communicator.cleanup();
        break;
        
      default:
        console.log(chalk.red(`未知命令: ${command}`));
        process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`命令执行失败: ${error.message}`));
    process.exit(1);
  } finally {
    await communicator.cleanup();
  }
}

module.exports = AgentCommunicator;