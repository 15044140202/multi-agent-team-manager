#!/usr/bin/env node

/**
 * Basic Usage Example - 多Agent团队管理器基础使用示例
 * 展示如何使用多Agent团队管理器创建和管理团队
 */

const chalk = require('chalk');
const path = require('path');

// 导入TeamManager
const TeamManager = require('../scripts/team-manager');

console.log(chalk.cyan('🚀 === 多Agent团队管理器基础使用示例 ===\n'));

async function runBasicExample() {
  console.log(chalk.blue('1. 创建团队经理'));
  
  // 创建团队经理
  const teamManager = new TeamManager({
    teamName: '示例开发团队',
    maxAgents: 3,
    autoAssign: true,
    communication: {
      enabled: true,
      channels: ['direct', 'broadcast']
    }
  });
  
  console.log(chalk.green(`✅ 团队经理创建成功: ${teamManager.config.teamName}`));
  
  console.log(chalk.blue('\n2. 添加Agent到团队'));
  
  // 添加Agent
  await teamManager.addAgent({
    id: 'frontend-dev',
    name: '前端开发',
    skills: ['javascript', 'react', 'vue', 'css'],
    role: 'developer'
  });
  
  await teamManager.addAgent({
    id: 'backend-dev',
    name: '后端开发',
    skills: ['nodejs', 'python', 'database', 'api'],
    role: 'developer'
  });
  
  await teamManager.addAgent({
    id: 'qa-engineer',
    name: '测试工程师',
    skills: ['testing', 'automation', 'bug-tracking'],
    role: 'tester'
  });
  
  console.log(chalk.green('✅ 3个Agent添加成功'));
  
  // 显示Agent列表
  const agents = teamManager.getAgents();
  console.log(chalk.gray('\n当前团队Agent:'));
  agents.forEach(agent => {
    console.log(chalk.gray(`  • ${agent.name} (${agent.id}) - 技能: ${agent.skills.join(', ')}`));
  });
  
  console.log(chalk.blue('\n3. 添加任务到团队'));
  
  // 添加任务
  await teamManager.addTask({
    id: 'task-ui-design',
    title: '设计用户界面',
    description: '设计应用的用户界面和用户体验',
    priority: 'high',
    estimatedTime: '8h',
    requiredSkills: ['javascript', 'react', 'css']
  });
  
  await teamManager.addTask({
    id: 'task-api-development',
    title: '开发后端API',
    description: '开发RESTful API接口',
    priority: 'high',
    estimatedTime: '12h',
    requiredSkills: ['nodejs', 'api', 'database']
  });
  
  await teamManager.addTask({
    id: 'task-testing',
    title: '进行系统测试',
    description: '执行单元测试和集成测试',
    priority: 'medium',
    estimatedTime: '6h',
    requiredSkills: ['testing', 'automation']
  });
  
  console.log(chalk.green('✅ 3个任务添加成功'));
  
  // 显示任务列表
  const tasks = teamManager.getTasks();
  console.log(chalk.gray('\n当前团队任务:'));
  tasks.forEach(task => {
    console.log(chalk.gray(`  • ${task.title} (${task.priority}) - 预估: ${task.estimatedTime}`));
  });
  
  console.log(chalk.blue('\n4. 自动分配任务'));
  
  // 自动分配任务
  const assignments = await teamManager.autoAssignTasks();
  
  console.log(chalk.green('✅ 任务分配完成'));
  console.log(chalk.gray('\n任务分配结果:'));
  
  assignments.forEach(assignment => {
    const task = tasks.find(t => t.id === assignment.taskId);
    const agent = agents.find(a => a.id === assignment.agentId);
    
    if (task && agent) {
      console.log(chalk.gray(`  • ${task.title} → ${agent.name}`));
    }
  });
  
  console.log(chalk.blue('\n5. 启动团队协作'));
  
  // 启动团队
  await teamManager.startTeam();
  
  console.log(chalk.green('✅ 团队已启动，开始协作'));
  
  console.log(chalk.blue('\n6. 监控团队进度'));
  
  // 获取团队状态
  const teamStatus = teamManager.getTeamStatus();
  
  console.log(chalk.gray(`团队名称: ${teamStatus.teamName}`));
  console.log(chalk.gray(`团队状态: ${teamStatus.status}`));
  console.log(chalk.gray(`活跃Agent: ${teamStatus.activeAgents}`));
  console.log(chalk.gray(`总任务数: ${teamStatus.totalTasks}`));
  console.log(chalk.gray(`进行中任务: ${teamStatus.inProgressTasks}`));
  console.log(chalk.gray(`已完成任务: ${teamStatus.completedTasks}`));
  
  console.log(chalk.blue('\n7. Agent间通信示例'));
  
  // 发送消息
  const messageId = teamManager.sendMessage({
    from: 'frontend-dev',
    to: 'backend-dev',
    message: 'API接口设计完成了吗？',
    type: 'question'
  });
  
  console.log(chalk.green(`✅ 消息发送成功 (ID: ${messageId})`));
  
  // 广播消息
  const broadcastId = teamManager.broadcastMessage({
    from: 'system',
    message: '每日站会将在10分钟后开始',
    channel: 'broadcast'
  });
  
  console.log(chalk.green(`✅ 广播消息发送成功 (ID: ${broadcastId})`));
  
  console.log(chalk.blue('\n8. 查看团队报告'));
  
  // 生成团队报告
  const report = teamManager.generateTeamReport();
  
  console.log(chalk.gray('\n团队报告摘要:'));
  console.log(chalk.gray(`生成时间: ${report.generatedAt}`));
  console.log(chalk.gray(`团队效率: ${report.teamEfficiency}%`));
  console.log(chalk.gray(`任务完成率: ${report.taskCompletionRate}%`));
  console.log(chalk.gray(`平均任务时间: ${report.avgTaskTime}`));
  
  console.log(chalk.blue('\n9. 停止团队'));
  
  // 停止团队
  await teamManager.stopTeam();
  
  console.log(chalk.green('✅ 团队已停止'));
  
  console.log(chalk.cyan('\n🎉 示例运行完成！'));
  console.log(chalk.gray('\n这个示例展示了多Agent团队管理器的基本功能：'));
  console.log(chalk.gray('  • 创建团队经理'));
  console.log(chalk.gray('  • 添加和管理Agent'));
  console.log(chalk.gray('  • 添加和分配任务'));
  console.log(chalk.gray('  • Agent间通信'));
  console.log(chalk.gray('  • 团队进度监控'));
  console.log(chalk.gray('  • 生成团队报告'));
  
  console.log(chalk.yellow('\n💡 提示: 查看其他示例了解高级功能：'));
  console.log(chalk.gray('  • advanced-features.js - 高级功能示例'));
  console.log(chalk.gray('  • conflict-resolution.js - 冲突解决示例'));
  console.log(chalk.gray('  • file-sync-example.js - 文件同步示例'));
}

// 运行示例
runBasicExample().catch(error => {
  console.error(chalk.red('示例运行失败:'), error);
  process.exit(1);
});

module.exports = { runBasicExample };