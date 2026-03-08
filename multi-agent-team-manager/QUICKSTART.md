# 多Agent团队管理器 - 快速开始指南

## 🚀 5分钟快速上手

### 1. 安装技能

```bash
# 通过ClawHub安装
clawhub install multi-agent-team-manager

# 或手动安装
npm install multi-agent-team-manager
```

### 2. 基本使用

```javascript
const { TeamManager } = require('multi-agent-team-manager');

// 创建团队经理
const manager = new TeamManager({
  teamName: '我的团队',
  maxAgents: 3
});

// 添加Agent
await manager.addAgent({
  id: 'agent1',
  name: '前端开发',
  skills: ['javascript', 'react']
});

// 添加任务
await manager.addTask({
  id: 'task1',
  title: '开发登录页面',
  priority: 'high'
});

// 自动分配任务
await manager.autoAssignTasks();

// 启动团队
await manager.startTeam();
```

### 3. 核心功能示例

#### 创建完整团队
```javascript
const manager = new TeamManager({
  teamName: '全栈开发团队',
  agents: [
    { id: 'frontend', name: '前端', skills: ['vue', 'css'] },
    { id: 'backend', name: '后端', skills: ['nodejs', 'database'] },
    { id: 'designer', name: '设计', skills: ['figma', 'ui'] }
  ],
  communication: {
    enabled: true,
    channels: ['direct', 'broadcast']
  }
});
```

#### 智能任务调度
```javascript
// 添加复杂任务
await manager.addTask({
  id: 'project-x',
  title: '电商项目',
  description: '完整的电商平台开发',
  priority: 'high',
  estimatedTime: '40h',
  requiredSkills: ['vue', 'nodejs', 'database'],
  dependencies: ['design-complete'] // 依赖其他任务
});

// 查看任务分配
const assignments = manager.getTaskAssignments();
```

#### 实时进度监控
```javascript
// 获取团队状态
const status = manager.getTeamStatus();
console.log(`进度: ${status.progressPercentage}%`);
console.log(`进行中: ${status.inProgressTasks}个任务`);

// 生成报告
const report = manager.generateTeamReport();
```

### 4. 命令行使用

```bash
# 创建团队
team-manager create --name "开发团队" --size 3

# 添加任务
team-manager task add --title "API开发" --priority high

# 查看状态
team-manager status

# 监控进度
team-manager monitor --live
```

## 📋 核心概念

### Agent（代理）
- 团队中的工作单元
- 具有特定技能和能力
- 可以执行任务和通信

### Task（任务）
- 需要完成的工作项
- 有优先级、预估时间和技能要求
- 可以有关联和依赖关系

### Manager（经理）
- 团队的协调者
- 负责任务分配和进度监控
- 用户只需与经理交互

### Communication（通信）
- Agent间的消息传递
- 经理的广播通知
- 文件共享和同步

## 🔧 配置选项

### 基本配置
```javascript
{
  teamName: '团队名称',
  maxAgents: 5,              // 最大Agent数量
  autoAssign: true,          // 自动分配任务
  communication: {
    enabled: true,           // 启用通信
    channels: ['direct', 'broadcast']
  }
}
```

### 高级配置
```javascript
{
  scheduling: {
    algorithm: 'weighted_round_robin', // 调度算法
    loadBalancing: true                // 负载均衡
  },
  monitoring: {
    enabled: true,           // 启用监控
    interval: 10000          // 监控间隔(ms)
  },
  conflictResolution: {
    autoResolve: true,       // 自动解决冲突
    strategy: 'version'      // 解决策略
  }
}
```

## 🛠️ 故障排除

### 常见问题

#### 1. Agent无法启动
```bash
# 检查权限
team-manager debug --permissions

# 查看日志
team-manager logs --agent <agent-id>
```

#### 2. 任务分配失败
```javascript
// 检查Agent技能匹配
const agentSkills = manager.getAgentSkills('agent1');
const taskRequirements = manager.getTaskRequirements('task1');

// 手动分配任务
await manager.assignTaskManually('task1', 'agent1');
```

#### 3. 通信问题
```javascript
// 测试通信
const communicator = manager.getCommunicator();
const success = communicator.testConnection('agent1', 'agent2');

// 重置通信
await communicator.resetConnections();
```

### 调试工具
```bash
# 查看详细状态
team-manager debug --verbose

# 性能分析
team-manager debug --performance

# 生成诊断报告
team-manager debug --report
```

## 📚 下一步

### 学习更多
1. **查看完整文档** - `docs/` 目录
2. **运行示例** - `examples/` 目录
3. **阅读API参考** - `API-REFERENCE.md`

### 探索高级功能
1. **冲突解决系统** - 自动检测和解决冲突
2. **文件同步** - Agent间的文件共享
3. **角色管理** - 精细的权限控制
4. **进度监控** - 实时可视化监控

### 集成到项目
```javascript
// 在OpenClaw技能中使用
module.exports = {
  name: 'my-skill',
  description: '使用团队管理器的技能',
  execute: async (context) => {
    const manager = new TeamManager({
      teamName: '技能团队'
    });
    
    // 使用团队管理器处理任务
    await manager.processTask(context.task);
    
    return { success: true };
  }
};
```

## 🆘 获取帮助

- **问题报告**: GitHub Issues
- **文档**: 查看 `docs/` 目录
- **社区**: OpenClaw Discord
- **示例**: 运行 `examples/` 中的示例

---

**立即开始高效的多Agent团队协作！** 🚀

> 提示: 运行 `node examples/basic-usage.js` 查看完整示例