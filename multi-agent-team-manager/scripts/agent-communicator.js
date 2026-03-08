#!/usr/bin/env node

/**
 * Agent Communicator - Agent通信协调�? * 管理Agent间的通信、消息传递和协作
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');
const moment = require('moment');
const WebSocket = require('ws');

class AgentCommunicator extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      enabled: true,
      protocols: ['direct', 'broadcast', 'group', 'file_share'],
      encryption: false,
      compression: true,
      maxMessageSize: 1024 * 1024, // 1MB
      messageTimeout: 30000, // 30�?      retryAttempts: 3,
      heartbeatInterval: 10000, // 10�?      connectionTimeout: 5000, // 5�?      logging: {
        enabled: true,
        level: 'info'
      }
    });
    
    this.state = {
      initialized: false,
      running: false,
      agents: new Map(), // agentId -> connection info
      connections: new Map(), // connectionId -> WebSocket
      messages: [], // 消息历史
      groups: new Map(), // groupId -> [agentIds]
      channels: new Map(), // channelId -> {type, subscribers}
      statistics: {
        messagesSent: 0,
        messagesReceived: 0,
        messagesFailed: 0,
        connectionsOpened: 0,
        connectionsClosed: 0,
        avgLatency: 0
      }
    };
    
    console.log(chalk.cyan(`📡 Agent通信协调器初始化`));
  }
  
  /**
   * 初始化通信系统
   */
  async initialize() {
    if (this.state.initialized) {
      this.log('warn', '通信系统已经初始�?);
      return true;
    }
    
    try {
      this.log('info', '初始化通信系统...');
      
      // 创建默认通道
      await this.createDefaultChannels();
      
      // 设置消息处理�?      this.setupMessageHandlers();
      
      this.state.initialized = true;
      this.log('info', '通信系统初始化完�?);
      
      this.emit('initialized', this.state);
      
      return true;
    } catch (error) {
      this.log('error', '通信系统初始化失�?, { error: error.message });
      throw error;
    }
  }
  
  /**
   * 创建默认通道
   */
  async createDefaultChannels() {
    // 广播通道
    this.createChannel('broadcast', 'broadcast', []);
    
    // 系统通知通道
    this.createChannel('system', 'broadcast', []);
    
    // 文件共享通道
    this.createChannel('file_share', 'group', []);
    
    this.log('info', '默认通道创建完成');
  }
  
  /**
   * 设置消息处理�?   */
  setupMessageHandlers() {
    // 注册消息类型处理�?    this.messageHandlers = {
      'text': this.handleTextMessage.bind(this),
      'file': this.handleFileMessage.bind(this),
      'command': this.handleCommandMessage.bind(this),
      'status': this.handleStatusMessage.bind(this),
      'help_request': this.handleHelpRequest.bind(this),
      'help_response': this.handleHelpResponse.bind(this),
      'task_update': this.handleTaskUpdate.bind(this),
      'broadcast': this.handleBroadcastMessage.bind(this)
    };
  }
  
  /**
   * 注册Agent
   */
  async registerAgent(agentInfo) {
    const agentId = agentInfo.id;
    
    const agentData = {
      id: agentId,
      name: agentInfo.name || `Agent-${agentId.substring(0, 8)}`,
      status: 'offline',
      capabilities: agentInfo.capabilities || ['text', 'command'],
      subscriptions: new Set(['broadcast', 'system']),
      connection: null,
      lastSeen: null,
      metadata: agentInfo.metadata || {}
    };
    
    this.state.agents.set(agentId, agentData);
    
    this.log('info', `Agent注册: ${agentData.name}`, { 
      capabilities: agentData.capabilities.length 
    });
    
    this.emit('agent_registered', agentData);
    
    return agentData;
  }
  
  /**
   * 连接Agent
   */
  async connectAgent(agentId, connectionInfo) {
    const agent = this.state.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent未注�? ${agentId}`);
    }
    
    // 创建WebSocket连接（模拟）
    const connectionId = `conn_${Date.now()}_${agentId}`;
    
    const connection = {
      id: connectionId,
      agentId,
      status: 'connected',
      connectedAt: Date.now(),
      lastActivity: Date.now(),
      latency: 0,
      metadata: connectionInfo || {}
    };
    
    agent.connection = connection;
    agent.status = 'online';
    agent.lastSeen = Date.now();
    
    this.state.connections.set(connectionId, connection);
    this.state.statistics.connectionsOpened++;
    
    this.log('info', `Agent连接: ${agent.name}`, { connectionId });
    
    // 发送欢迎消�?    await this.sendWelcomeMessage(agentId);
    
    this.emit('agent_connected', { agent, connection });
    
    return connection;
  }
  
  /**
   * 断开Agent连接
   */
  async disconnectAgent(agentId, reason = '手动断开') {
    const agent = this.state.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent未注�? ${agentId}`);
    }
    
    if (!agent.connection) {
      this.log('warn', `Agent未连�? ${agent.name}`);
      return false;
    }
    
    const connection = agent.connection;
    
    // 更新状�?    agent.connection = null;
    agent.status = 'offline';
    
    this.state.connections.delete(connection.id);
    this.state.statistics.connectionsClosed++;
    
    this.log('info', `Agent断开连接: ${agent.name}`, { reason });
    
    // 通知其他Agent
    await this.broadcastToChannel('system', {
      type: 'agent_disconnected',
      agentId,
      agentName: agent.name,
      reason,
      timestamp: Date.now()
    }, [agentId]); // 排除自己
    
    this.emit('agent_disconnected', { agent, connection, reason });
    
    return true;
  }
  
  /**
   * 发送欢迎消�?   */
  async sendWelcomeMessage(agentId) {
    const agent = this.state.agents.get(agentId);
    if (!agent) return;
    
    const welcomeMessage = {
      id: `msg_${Date.now()}`,
      type: 'system',
      from: 'system',
      to: agentId,
      timestamp: Date.now(),
      content: {
        message: `欢迎 ${agent.name} 加入团队！`,
        channels: Array.from(agent.subscriptions),
        onlineAgents: this.getOnlineAgents().length,
        systemTime: new Date().toISOString()
      }
    };
    
    // 记录消息
    this.state.messages.push(welcomeMessage);
    
    this.log('info', `发送欢迎消息给: ${agent.name}`);
    
    this.emit('message_sent', welcomeMessage);
    
    return welcomeMessage;
  }
  
  /**
   * 发送消�?   */
  async sendMessage(message) {
    const messageId = message.id || `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    const fullMessage = {
      id: messageId,
      type: message.type || 'text',
      from: message.from,
      to: message.to,
      timestamp: Date.now(),
      content: message.content,
      metadata: message.metadata || {},
      priority: message.priority || 'normal',
      requiresAck: message.requiresAck !== false
    };
    
    // 验证发送�?    const sender = this.state.agents.get(fullMessage.from);
    if (!sender) {
      throw new Error(`发送者未注册: ${fullMessage.from}`);
    }
    
    // 验证接收�?    const receiver = this.state.agents.get(fullMessage.to);
    if (!receiver) {
      throw new Error(`接收者未注册: ${fullMessage.to}`);
    }
    
    // 检查接收者是否在�?    if (receiver.status !== 'online') {
      this.log('warn', `接收者离�? ${receiver.name}`, { messageId });
      
      if (fullMessage.requiresAck) {
        // 存储离线消息
        receiver.offlineMessages = receiver.offlineMessages || [];
        receiver.offlineMessages.push(fullMessage);
        
        this.emit('message_queued', { message: fullMessage, reason: 'receiver_offline' });
        
        return { sent: false, queued: true, messageId, reason: 'receiver_offline' };
      }
      
      return { sent: false, messageId, reason: 'receiver_offline' };
    }
    
    // 记录消息
    this.state.messages.push(fullMessage);
    this.state.statistics.messagesSent++;
    
    // 处理消息
    const handler = this.messageHandlers[fullMessage.type];
    if (handler) {
      try {
        await handler(fullMessage);
      } catch (error) {
        this.log('error', `消息处理失败: ${fullMessage.type}`, { 
          messageId, 
          error: error.message 
        });
        this.state.statistics.messagesFailed++;
        return { sent: false, messageId, error: error.message };
      }
    } else {
      this.log('warn', `未知消息类型: ${fullMessage.type}`, { messageId });
    }
    
    this.log('info', `消息发�? ${sender.name} -> ${receiver.name}`, { 
      type: fullMessage.type,
      messageId 
    });
    
    this.emit('message_sent', fullMessage);
    
    return { sent: true, messageId };
  }
  
  /**
   * 广播消息
   */
  async broadcast(message, options = {}) {
    const { exclude = [], channel = 'broadcast', priority = 'normal' } = options;
    
    const onlineAgents = this.getOnlineAgents();
    const targets = onlineAgents
      .filter(agent => !exclude.includes(agent.id))
      .map(agent => agent.id);
    
    if (targets.length === 0) {
      this.log('warn', '广播失败: 没有在线Agent');
      return { broadcasted: false, targets: 0 };
    }
    
    const broadcastId = `broadcast_${Date.now()}`;
    let successCount = 0;
    let failCount = 0;
    
    for (const agentId of targets) {
      try {
        await this.sendMessage({
          id: `${broadcastId}_${agentId}`,
          type: 'broadcast',
          from: message.from || 'system',
          to: agentId,
          content: message.content,
          metadata: { ...message.metadata, broadcastId, channel },
          priority,
          requiresAck: false
        });
        successCount++;
      } catch (error) {
        failCount++;
        this.log('error', `广播失败�? ${agentId}`, { error: error.message });
      }
    }
    
    this.log('info', `广播完成`, { 
      channel,
      successCount,
      failCount,
      total: targets.length 
    });
    
    this.emit('broadcast_completed', { 
      broadcastId, 
      channel, 
      successCount, 
      failCount,
      message 
    });
    
    return { 
      broadcasted: true, 
      broadcastId, 
      successCount, 
      failCount,
      total: targets.length 
    };
  }
  
  /**
   * 创建通道
   */
  createChannel(channelId, type = 'group', initialSubscribers = []) {
    const channel = {
      id: channelId,
      type, // 'direct', 'group', 'broadcast'
      subscribers: new Set(initialSubscribers),
      createdAt: Date.now(),
      metadata: {}
    };
    
    this.state.channels.set(channelId, channel);
    
    this.log('info', `通道创建: ${channelId}`, { type, subscribers: initialSubscribers.length });
    
    this.emit('channel_created', channel);
    
    return channel;
  }
  
  /**
   * 订阅通道
   */
  subscribeToChannel(agentId, channelId) {
    const agent = this.state.agents.get(agentId);
    const channel = this.state.channels.get(channelId);
    
    if (!agent) {
      throw new Error(`Agent未注�? ${agentId}`);
    }
    
    if (!channel) {
      throw new Error(`通道不存�? ${channelId}`);
    }
    
    if (channel.type === 'direct' && channel.subscribers.size >= 2) {
      throw new Error(`直接通道只能�?个订阅者`);
    }
    
    agent.subscriptions.add(channelId);
    channel.subscribers.add(agentId);
    
    this.log('info', `Agent订阅通道: ${agent.name} -> ${channelId}`);
    
    this.emit('channel_subscribed', { agent, channel });
    
    return true;
  }
  
  /**
   * 取消订阅通道
   */
  unsubscribeFromChannel(agentId, channelId) {
    const agent = this.state.agents.get(agentId);
    const channel = this.state.channels.get(channelId);
    
    if (!agent || !channel) {
      return false;
    }
    
    agent.subscriptions.delete(channelId);
    channel.subscribers.delete(agentId);
    
    this.log('info', `Agent取消订阅通道: ${agent.name} -> ${channelId}`);
    
    this.emit('channel_unsubscribed', { agent, channel });
    
    return true;
  }
  
  /**
   * 向通道广播
   */
  async broadcastToChannel(channelId, message, exclude = []) {
    const channel = this.state.channels.get(channelId);
    if (!channel) {
      throw new Error(`通道不存�? ${channelId}`);
    }
    
    const subscribers = Array.from(channel.subscribers)
      .filter(agentId => !exclude.includes(agentId));
    
    if (subscribers.length === 0) {
      this.log('warn', `通道无订阅�? ${channelId}`);
      return { broadcasted: false, subscribers: 0 };
    }
    
    return this.broadcast(message, { 
      exclude, 
      channel: channelId,
      priority: 'normal' 
    });
  }
  
  /**
   * 创建群组
   */
  createGroup(groupId, name, initialMembers = []) {
    const group = {
      id: groupId,
      name,
      members: new Set(initialMembers),
      createdAt: Date.now(),
      metadata: {}
    };
    
    this.state.groups.set(groupId, group);
    
    // 创建对应的通道
    const channelId = `group_${groupId}`;
    this.createChannel(channelId, 'group', initialMembers);
    
    this.log('info', `群组创建: ${name}`, { members: initialMembers.length });
    
    this.emit('group_created', group);
    
    return group;
  }
  
  /**
   * 添加成员到群�?   */
  addToGroup(groupId, agentId) {
    const group = this.state.groups.get(groupId);
    const agent = this.state.agents.get(agentId);
    
    if (!group) {
      throw new Error(`群组不存�? ${groupId}`);
    }
    
    if (!agent) {
      throw new Error(`Agent未注�? ${agentId}`);
    }
    
    group.members.add(agentId);
    
    // 订阅群组通道
    const channelId = `group_${groupId}`;
    this.subscribeToChannel(agentId, channelId);
    
    this.log('info', `成员添加到群�? ${agent.name} -> ${group.name}`);
    
    this.emit('group_member_added', { group, agent });
    
    return true;
  }
  
  /**
   * 从群组移除成�?   */
  removeFromGroup(groupId, agentId) {
    const group = this.state.groups.get(groupId);
    const agent = this.state.agents.get(agentId);
    
    if (!group || !agent) {
      return false;
    }
    
    group.members.delete(agentId);
    
    // 取消订阅群组通道
    const channelId = `group_${groupId}`;
    this.unsubscribeFromChannel(agentId, channelId);
    
    this.log('info', `成员从群组移�? ${agent.name} -> ${group.name}`);
    
    this.emit('group_member_removed', { group, agent });
    
    return true;
  }
  
  /**
   * 向群组发送消�?   */
  async sendToGroup(groupId, message) {
    const group = this.state.groups.get(groupId);
    if (!group) {
      throw new Error(`群组不存�? ${groupId}`);
    }
    
    const channelId = `group_${groupId}`;
    return this.broadcastToChannel(channelId, message);
  }
  
  /**
   * 处理文本消息
   */
  async handleTextMessage(message) {
    // 文本消息直接传�?    this.emit('text_message', message);
    
    // 可以添加内容过滤、敏感词检测等
    
    return true;
  }
  
  /**
   * 处理文件消息
   */
  async handleFileMessage(message) {
    const { fileName, fileSize, fileType, data } = message.content;
    
    // 验证文件大小
    if (fileSize > this.config.maxMessageSize) {
      throw new Error(`文件大小超过限制: ${fileSize} > ${this.config.maxMessageSize}`);
    }
    
    // 记录文件传输
    this.log('info', `文件传输: ${fileName}`, { 
      from: message.from,
      to: message.to,
      size: fileSize,
      type: fileType 
    });
    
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
   * 处理状态消�?   */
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
      
      this.log('info', `Agent状态更�? ${agent.name}`, { 
        oldStatus, 
        newStatus: status 
      });
      
      // 广播状态变�?      await this.broadcastToChannel('system', {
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
    
    // 转发给请求�?    await this.sendMessage({
      type: 'help_offer',
      from: message.from,
      to: message.content.to, // 原始请求�?      content: {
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
    // 广播消息直接传�?    this.emit('broadcast_message', message);
    
    return true;
  }
  
  /**
   * 检查命令权�?   */
  hasCommandPermission(agent, command) {
    // 简单的权限检�?    const adminCommands = ['shutdown', 'restart', 'config'];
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
   * 启动心跳检�?   */
  startHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    
    this.heartbeatInterval = setInterval(() => {
      this.performHeartbeat();
    }, this.config.heartbeatInterval);
    
    this.log('info', '心跳检测启�?, { interval: this.config.heartbeatInterval });
  }
  
  /**
   * 执行心跳检�?   */
  async performHeartbeat() {
    const onlineAgents = this.getOnlineAgents();
    const now = Date.now();
    
    for (const agent of onlineAgents) {
      // 检查最后活动时�?      if (agent.lastSeen && (now - agent.lastSeen) > this.config.connectionTimeout) {
        this.log('warn', `Agent心跳超时: ${agent.name}`, { 
          lastSeen: new Date(agent.lastSeen).toISOString(),
          elapsed: `${(now - agent.lastSeen) / 1000}s` 
        });
        
        // 标记为离�?        agent.status = 'offline';
        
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
   * 停止心跳检�?   */
  stopHeartbeat() {
    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
      this.heartbeatInterval = null;
      this.log('info', '心跳检测停�?);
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
      this.log('warn', '通信系统已经在运�?);
      return true;
    }
    
    try {
      this.log('info', '启动通信系统...');
      
      // 启动心跳检�?      this.startHeartbeat();
      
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
      
      // 停止心跳检�?      this.stopHeartbeat();
      
      // 断开所有连�?      const onlineAgents = this.getOnlineAgents();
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
 * 命令行接�? */
if (require.main === module) {
  const argv = require('yargs/yargs')(process.argv.slice(2))
    .command('stats', '查看通信统计')
    .command('agents', '查看Agent状�?)
    .command('start', '启动通信系统')
    .command('stop', '停止通信系统')
    .command('test', '测试通信功能')
    .help()
    .argv;
  
  const command = argv._[0];
  
  if (!command) {
    console.log(chalk.cyan('📡 Agent通信协调�?));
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
        console.log(chalk.cyan('👥 Agent状�?));
        console.log(JSON.stringify(agentStats, null, 2));
        break;
        
      case 'start':
        await communicator.start();
        console.log(chalk.green('�?通信系统已启�?));
        break;
        
      case 'stop':
        await communicator.stop();
        console.log(chalk.green('�?通信系统已停�?));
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
        
        // 发送测试消�?        const result = await communicator.sendMessage({
          from: 'test1',
          to: 'test2',
          type: 'text',
          content: { text: '测试消息' }
        });
        
        console.log(chalk.green('�?通信测试完成'));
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
