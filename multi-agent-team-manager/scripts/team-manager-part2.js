  /**
   * 通知Agent
   */
  async notifyAgent(agentId, message) {
    const agent = this.state.agents.get(agentId);
    if (!agent) {
      throw new Error(`Agent不存在: ${agentId}`);
    }
    
    // 记录通信
    const communication = {
      id: uuidv4(),
      timestamp: Date.now(),
      from: 'manager',
      to: agentId,
      type: message.type || 'notification',
      content: message,
      delivered: false
    };
    
    this.state.communications.push(communication);
    
    this.log('info', `发送通知给Agent: ${agent.name}`, { type: message.type });
    
    // 这里实际会通过OpenClaw的sessions_send发送消息
    // 为了简化，我们模拟发送成功
    communication.delivered = true;
    communication.deliveredAt = Date.now();
    
    this.emit('agent_notified', { agent, message, communication });
    
    return communication;
  }
  
  /**
   * 处理Agent消息
   */
  async handleAgentMessage(data) {
    const { agentId, message } = data;
    
    this.log('info', `收到Agent消息: ${agentId}`, { type: message.type });
    
    // 记录通信
    const communication = {
      id: uuidv4(),
      timestamp: Date.now(),
      from: agentId,
      to: 'manager',
      type: message.type || 'message',
      content: message,
      delivered: true
    };
    
    this.state.communications.push(communication);
    
    // 根据消息类型处理
    switch (message.type) {
      case 'task_progress':
        await this.handleTaskProgress(agentId, message);
        break;
      case 'task_completed':
        await this.handleTaskCompleted(agentId, message);
        break;
      case 'task_failed':
        await this.handleTaskFailed(agentId, message);
        break;
      case 'help_request':
        await this.handleHelpRequest(agentId, message);
        break;
      case 'status_update':
        await this.handleStatusUpdate(agentId, message);
        break;
      default:
        this.log('warn', `未知消息类型: ${message.type}`);
    }
    
    this.emit('message_processed', { agentId, message, communication });
  }
  
  /**
   * 处理任务进度更新
   */
  async handleTaskProgress(agentId, message) {
    const { taskId, progress, details } = message;
    
    const task = this.state.tasks.get(taskId);
    if (!task) {
      this.log('error', `任务不存在: ${taskId}`);
      return;
    }
    
    task.progress = progress;
    task.updatedAt = Date.now();
    
    if (details) {
      task.details = details;
    }
    
    this.log('info', `任务进度更新: ${task.title}`, { progress, agentId });
    this.emit('task_progress_updated', { task, agentId, progress });
  }
  
  /**
   * 处理任务完成
   */
  async handleTaskCompleted(agentId, message) {
    const { taskId, result } = message;
    
    await this.completeTask(taskId, result);
  }
  
  /**
   * 处理任务失败
   */
  async handleTaskFailed(agentId, message) {
    const { taskId, error } = message;
    
    await this.failTask(taskId, new Error(error));
  }
  
  /**
   * 处理帮助请求
   */
  async handleHelpRequest(agentId, message) {
    const { taskId, issue, request } = message;
    
    this.log('info', `收到帮助请求: ${agentId}`, { taskId, issue });
    
    // 查找其他可用agent提供帮助
    const availableAgents = Array.from(this.state.agents.values())
      .filter(agent => agent.id !== agentId && agent.status === 'active');
    
    if (availableAgents.length > 0) {
      const helper = availableAgents[0];
      
      // 通知帮助者
      await this.notifyAgent(helper.id, {
        type: 'help_request',
        from: agentId,
        taskId,
        issue,
        request
      });
      
      this.log('info', `分配帮助者: ${helper.name} -> ${agentId}`);
    } else {
      this.log('warn', `没有可用agent提供帮助: ${agentId}`);
      
      // 通知请求者
      await this.notifyAgent(agentId, {
        type: 'help_unavailable',
        message: '暂时没有可用agent提供帮助'
      });
    }
  }
  
  /**
   * 处理状态更新
   */
  async handleStatusUpdate(agentId, message) {
    const { status, details } = message;
    
    const agent = this.state.agents.get(agentId);
    if (!agent) {
      this.log('error', `Agent不存在: ${agentId}`);
      return;
    }
    
    const oldStatus = agent.status;
    agent.status = status;
    agent.updatedAt = Date.now();
    
    if (details) {
      agent.details = details;
    }
    
    this.log('info', `Agent状态更新: ${agent.name}`, { oldStatus, newStatus: status });
    this.emit('agent_status_updated', { agent, oldStatus, newStatus: status });
    
    // 如果agent从busy变为其他状态，检查其任务
    if (oldStatus === 'busy' && status !== 'busy') {
      const agentTasks = Array.from(this.state.tasks.values())
        .filter(task => task.assignee === agentId && task.status === 'in_progress');
      
      for (const task of agentTasks) {
        await this.rescheduleTask(task.id, `Agent状态变更: ${oldStatus} -> ${status}`);
      }
    }
  }
  
  /**
   * 处理任务更新
   */
  async handleTaskUpdate(data) {
    // 处理任务相关更新
    this.emit('task_update_processed', data);
  }
  
  /**
   * 处理Agent状态变更
   */
  async handleAgentStatusChange(data) {
    const { agentId, oldStatus, newStatus } = data;
    
    this.log('info', `Agent状态变更: ${agentId}`, { oldStatus, newStatus });
    
    // 这里可以添加状态变更的特殊处理逻辑
  }
  
  /**
   * 获取团队状态
   */
  getTeamStatus() {
    return {
      teamId: this.config.teamId,
      teamName: this.config.teamName,
      initialized: this.state.initialized,
      running: this.state.running,
      agents: {
        total: this.state.agents.size,
        byStatus: _.countBy(Array.from(this.state.agents.values()), 'status'),
        list: Array.from(this.state.agents.values()).map(agent => ({
          id: agent.id,
          name: agent.name,
          role: agent.role,
          status: agent.status,
          performance: agent.performance
        }))
      },
      tasks: {
        total: this.state.tasks.size,
        byStatus: _.countBy(Array.from(this.state.tasks.values()), 'status'),
        byPriority: _.countBy(Array.from(this.state.tasks.values()), 'priority'),
        list: Array.from(this.state.tasks.values()).map(task => ({
          id: task.id,
          title: task.title,
          status: task.status,
          priority: task.priority,
          assignee: task.assignee,
          progress: task.progress || 0,
          createdAt: task.createdAt,
          updatedAt: task.updatedAt
        }))
      },
      performance: this.state.performance,
      lastBackup: this.state.lastBackup
    };
  }
  
  /**
   * 获取团队进度
   */
  getTeamProgress() {
    const tasks = Array.from(this.state.tasks.values());
    const totalTasks = tasks.length;
    
    if (totalTasks === 0) {
      return {
        percentage: 0,
        completed: 0,
        inProgress: 0,
        pending: 0,
        failed: 0
      };
    }
    
    const completed = tasks.filter(t => t.status === 'completed').length;
    const inProgress = tasks.filter(t => t.status === 'in_progress').length;
    const pending = tasks.filter(t => t.status === 'pending').length;
    const failed = tasks.filter(t => t.status === 'failed').length;
    
    const percentage = Math.round((completed / totalTasks) * 100);
    
    return {
      percentage,
      completed,
      inProgress,
      pending,
      failed,
      total: totalTasks
    };
  }
  
  /**
   * 启动团队
   */
  async startTeam() {
    if (!this.state.initialized) {
      await this.initialize();
    }
    
    if (this.state.running) {
      this.log('warn', '团队已经在运行');
      return true;
    }
    
    try {
      this.log('info', '启动团队...');
      
      this.state.running = true;
      
      // 启动所有组件
      if (this.components.monitor.startMonitoring) {
        await this.components.monitor.startMonitoring();
      }
      
      this.log('info', '团队启动成功');
      this.emit('started', this.getTeamStatus());
      
      return true;
    } catch (error) {
      this.log('error', '团队启动失败', { error: error.message });
      this.state.running = false;
      throw error;
    }
  }
  
  /**
   * 停止团队
   */
  async stopTeam(reason = '手动停止') {
    if (!this.state.running) {
      this.log('warn', '团队已经停止');
      return true;
    }
    
    try {
      this.log('info', '停止团队...', { reason });
      
      // 停止监控
      if (this.monitoringInterval) {
        clearInterval(this.monitoringInterval);
      }
      
      // 停止备份
      if (this.backupInterval) {
        clearInterval(this.backupInterval);
      }
      
      // 保存最终状态
      await this.createBackup();
      
      this.state.running = false;
      
      this.log('info', '团队停止成功');
      this.emit('stopped', { reason, status: this.getTeamStatus() });
      
      return true;
    } catch (error) {
      this.log('error', '团队停止失败', { error: error.message });
      throw error;
    }
  }
  
  /**
   * 清理资源
   */
  async cleanup() {
    this.log('info', '清理团队资源...');
    
    // 停止团队
    if (this.state.running) {
      await this.stopTeam('清理资源');
    }
    
    // 关闭日志流
    if (this.logStream) {
      this.logStream.end();
    }
    
    // 清除所有监听器
    this.removeAllListeners();
    
    this.log('info', '团队资源清理完成');
  }
}

/**
 * 命令行接口
 */
async function main() {
  const argv = yargs(hideBin(process.argv))
    .command('create', '创建新团队', (yargs) => {
      return yargs
        .option('name', {
          alias: 'n',
          type: 'string',
          description: '团队名称',
          demandOption: true
        })
        .option('size', {
          alias: 's',
          type: 'number',
          description: '团队大小',
          default: 3
        })
        .option('roles', {
          alias: 'r',
          type: 'string',
          description: '团队角色（逗号分隔）',
          default: '前端,后端,测试'
        });
    })
    .command('status', '查看团队状态')
    .command('add-task', '添加任务', (yargs) => {
      return yargs
        .option('title', {
          alias: 't',
          type: 'string',
          description: '任务标题',
          demandOption: true
        })
        .option('priority', {
          alias: 'p',
          type: 'string',
          description: '任务优先级',
          choices: ['low', 'medium', 'high', 'critical'],
          default: 'medium'
        })
        .option('assignee', {
          alias: 'a',
          type: 'string',
          description: '指定分配者'
        });
    })
    .command('monitor', '监控团队进度', (yargs) => {
      return yargs
        .option('live', {
          alias: 'l',
          type: 'boolean',
          description: '实时监控',
          default: false
        })
        .option('interval', {
          alias: 'i',
          type: 'number',
          description: '刷新间隔（毫秒）',
          default: 5000
        });
    })
    .command('add-agent', '添加Agent', (yargs) => {
      return yargs
        .option('name', {
          alias: 'n',
          type: 'string',
          description: 'Agent名称',
          demandOption: true
        })
        .option('role', {
          alias: 'r',
          type: 'string',
          description: 'Agent角色',
          default: 'general'
        })
        .option('skills', {
          alias: 's',
          type: 'string',
          description: '技能（逗号分隔）',
          default: ''
        });
    })
    .command('stop', '停止团队')
    .command('cleanup', '清理团队资源')
    .help()
    .alias('help', 'h')
    .argv;
  
  const command = argv._[0];
  
  if (!command) {
    console.log(chalk.cyan('🚀 Multi-Agent Team Manager'));
    console.log(chalk.gray('使用 --help 查看可用命令'));
    process.exit(0);
  }
  
  try {
    switch (command) {
      case 'create':
        await handleCreateCommand(argv);
        break;
      case 'status':
        await handleStatusCommand();
        break;
      case 'add-task':
        await handleAddTaskCommand(argv);
        break;
      case 'monitor':
        await handleMonitorCommand(argv);
        break;
      case 'add-agent':
        await handleAddAgentCommand(argv);
        break;
      case 'stop':
        await handleStopCommand();
        break;
      case 'cleanup':
        await handleCleanupCommand();
        break;
      default:
        console.log(chalk.red(`未知命令: ${command}`));
        process.exit(1);
    }
  } catch (error) {
    console.error(chalk.red(`命令执行失败: ${error.message}`));
    process.exit(1);
  }
}

/**
 * 处理创建命令
 */
async function handleCreateCommand(argv) {
  console.log(chalk.cyan(`创建团队: ${argv.name}`));
  
  const roles = argv.roles.split(',').map(r => r.trim());
  
  const manager = new TeamManager({
    teamName: argv.name,
    maxAgents: argv.size
  });
  
  await manager.initialize();
  
  // 添加初始agents
  for (let i = 0; i < Math.min(argv.size, roles.length); i++) {
    await manager.addAgent({
      name: `${roles[i]}-Agent-${i + 1}`,
      role: roles[i],
      skills: [roles[i]]
    });
  }
  
  await manager.startTeam();
  
  console.log(chalk.green(`✅ 团队创建成功: ${argv.name}`));
  console.log(chalk.gray(`团队ID: ${manager.config.teamId}`));
  console.log(chalk.gray(`Agent数量: ${manager.state.agents.size}`));
  
  // 保存团队配置
  const configFile = path.join(process.cwd(), `${argv.name.replace(/\s+/g, '-')}-team.json`);
  fs.writeFileSync(configFile, JSON.stringify({
    teamId: manager.config.teamId,
    teamName: argv.name,
    manager: manager
  }, null, 2));
  
  console.log(chalk.gray(`配置已保存到: ${configFile}`));
}

/**
 * 处理状态命令
 */
async function handleStatusCommand() {
  // 这里应该加载现有团队
  // 为了简化，我们创建一个新团队来演示
  const manager = new TeamManager({
    teamName: '演示团队'
  });
  
  await manager.initialize();
  
  const status = manager.getTeamStatus();
  
  console.log(chalk.cyan('📊 团队状态'));
  console.log(chalk.gray(`团队: ${status.teamName} (${status.teamId})`));
  console.log(chalk.gray(`状态: ${status.running ? '运行中' : '已停止'}`));
  
  console.log(chalk.cyan('\n👥 Agents'));
  console.table(status.agents.list.map(a => ({
    名称: a.name,
    角色: a.role,
    状态: a.status,
    完成任务: a.performance.tasksCompleted
  })));
  
  console.log(chalk.cyan('\n📋 任务'));
  console.table(status.tasks.list.map(t => ({
    标题: t.title.length > 30 ? t.title.substring(0, 27) + '...' : t.title,
    状态: t.status,
    优先级: t.priority,
    分配者: t.assignee || '未分配',
    进度: t.progress ? `${t.progress}%` : '-'
  })));
}

/**
 * 处理添加任务命令
 */
async function handleAddTaskCommand(argv) {
  const manager = new TeamManager({
    teamName: '临时团队'
  });
  
  await manager.initialize();
  await manager.startTeam();
  
  const task = await manager.addTask({
    title: argv.title,
    priority: argv.priority,
    assignee: argv.assignee
  });
  
  console.log(chalk.green(`✅ 任务添加成功: ${task.title}`));
  console.log(chalk.gray(`任务ID: ${task.id}`));
  console.log(chalk.gray(`状态: ${task.status}`));
  console.log(chalk.gray(`优先级: ${task.priority}`));
  
  await manager.stopTeam();
}

/**
 * 处理监控命令
 */
async function handleMonitorCommand(argv) {
  const manager = new TeamManager({
    teamName: '监控团队',
    monitoring