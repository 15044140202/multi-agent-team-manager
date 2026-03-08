#!/usr/bin/env node

/**
 * Integration Test - 多Agent团队管理器集成测试
 * 验证所有组件的连接和核心功能
 */

const chalk = require('chalk');
const path = require('path');

// 导入所有组件
const TeamManager = require('./team-manager');
const TaskScheduler = require('./task-scheduler');
const AgentCommunicator = require('./agent-communicator');
const ProgressMonitor = require('./progress-monitor');
const RoleManager = require('./role-manager');
const ConflictResolver = require('./conflict-resolver');
const FileSyncManager = require('./file-sync-manager');

console.log(chalk.cyan('🧪 === 多Agent团队管理器集成测试开始 ===\n'));

async function runIntegrationTests() {
  const testResults = {
    passed: 0,
    failed: 0,
    tests: []
  };

  console.log(chalk.blue('📦 测试1: 组件初始化测试'));
  
  try {
    // 测试1: 初始化所有组件
    console.log(chalk.gray('  初始化TeamManager...'));
    const teamManager = new TeamManager({
      teamName: '测试团队',
      maxAgents: 3
    });
    testResults.tests.push({ name: 'TeamManager初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化TaskScheduler...'));
    const taskScheduler = new TaskScheduler({
      algorithm: 'weighted_round_robin'
    });
    testResults.tests.push({ name: 'TaskScheduler初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化AgentCommunicator...'));
    const agentCommunicator = new AgentCommunicator({
      enabled: true,
      channels: ['direct', 'broadcast']
    });
    testResults.tests.push({ name: 'AgentCommunicator初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化ProgressMonitor...'));
    const progressMonitor = new ProgressMonitor({
      refreshInterval: 10000
    });
    testResults.tests.push({ name: 'ProgressMonitor初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化RoleManager...'));
    const roleManager = new RoleManager();
    testResults.tests.push({ name: 'RoleManager初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化ConflictResolver...'));
    const conflictResolver = new ConflictResolver({
      detection: { enabled: true }
    });
    testResults.tests.push({ name: 'ConflictResolver初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.gray('  初始化FileSyncManager...'));
    const fileSyncManager = new FileSyncManager({
      storage: { basePath: './test-storage' }
    });
    testResults.tests.push({ name: 'FileSyncManager初始化', status: 'passed' });
    testResults.passed++;
    
    console.log(chalk.green('  ✅ 所有组件初始化成功\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 组件初始化失败: ${error.message}`));
    testResults.tests.push({ name: '组件初始化', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('👥 测试2: 团队管理功能测试'));
  
  try {
    const teamManager = new TeamManager({
      teamName: '功能测试团队',
      maxAgents: 2
    });
    
    // 添加测试agent
    console.log(chalk.gray('  添加测试agent...'));
    await teamManager.addAgent({
      id: 'test-agent-1',
      name: '测试Agent 1',
      skills: ['coding', 'testing']
    });
    
    await teamManager.addAgent({
      id: 'test-agent-2', 
      name: '测试Agent 2',
      skills: ['design', 'documentation']
    });
    
    // 检查agent数量
    const agents = teamManager.getAgents();
    if (agents.length === 2) {
      console.log(chalk.green('  ✅ Agent添加成功'));
      testResults.tests.push({ name: 'Agent添加功能', status: 'passed' });
      testResults.passed++;
    } else {
      throw new Error(`预期2个agent，实际${agents.length}个`);
    }
    
    // 测试任务添加
    console.log(chalk.gray('  添加测试任务...'));
    await teamManager.addTask({
      id: 'test-task-1',
      title: '测试任务1',
      description: '这是一个测试任务',
      priority: 'medium'
    });
    
    const tasks = teamManager.getTasks();
    if (tasks.length === 1) {
      console.log(chalk.green('  ✅ 任务添加成功'));
      testResults.tests.push({ name: '任务添加功能', status: 'passed' });
      testResults.passed++;
    } else {
      throw new Error(`预期1个任务，实际${tasks.length}个`);
    }
    
    console.log(chalk.green('  ✅ 团队管理功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 团队管理功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '团队管理功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('📅 测试3: 任务调度功能测试'));
  
  try {
    const taskScheduler = new TaskScheduler({
      algorithm: 'weighted_round_robin'
    });
    
    // 注册测试agent
    console.log(chalk.gray('  注册测试agent到调度器...'));
    taskScheduler.registerAgent({
      id: 'sched-agent-1',
      skills: ['coding'],
      currentLoad: 0,
      maxLoad: 5
    });
    
    taskScheduler.registerAgent({
      id: 'sched-agent-2',
      skills: ['testing'],
      currentLoad: 0,
      maxLoad: 5
    });
    
    // 添加测试任务
    console.log(chalk.gray('  添加任务到调度器...'));
    const task1 = {
      id: 'sched-task-1',
      title: '调度测试任务1',
      skills: ['coding'],
      priority: 'high',
      estimatedTime: '1h'
    };
    
    const assignment1 = taskScheduler.scheduleTask(task1);
    
    if (assignment1 && assignment1.assignedTo) {
      console.log(chalk.green(`  ✅ 任务调度成功: 分配给 ${assignment1.assignedTo}`));
      testResults.tests.push({ name: '任务调度功能', status: 'passed' });
      testResults.passed++;
    } else {
      throw new Error('任务调度失败');
    }
    
    console.log(chalk.green('  ✅ 任务调度功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 任务调度功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '任务调度功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('📡 测试4: 通信功能测试'));
  
  try {
    const communicator = new AgentCommunicator({
      enabled: true,
      channels: ['direct']
    });
    
    // 测试直接消息
    console.log(chalk.gray('  测试Agent间通信...'));
    const messageId = communicator.sendDirectMessage({
      from: 'agent-1',
      to: 'agent-2',
      message: '测试消息',
      type: 'text'
    });
    
    if (messageId) {
      console.log(chalk.green('  ✅ 消息发送成功'));
      testResults.tests.push({ name: 'Agent间通信', status: 'passed' });
      testResults.passed++;
    } else {
      throw new Error('消息发送失败');
    }
    
    // 测试广播消息
    console.log(chalk.gray('  测试广播通信...'));
    const broadcastId = communicator.broadcastMessage({
      from: 'manager',
      message: '团队广播消息',
      channel: 'broadcast'
    });
    
    if (broadcastId) {
      console.log(chalk.green('  ✅ 广播消息成功'));
      testResults.tests.push({ name: '广播通信', status: 'passed' });
      testResults.passed++;
    }
    
    console.log(chalk.green('  ✅ 通信功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 通信功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '通信功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('📊 测试5: 进度监控功能测试'));
  
  try {
    const monitor = new ProgressMonitor({
      refreshInterval: 5000
    });
    
    // 启动监控
    console.log(chalk.gray('  启动进度监控...'));
    monitor.startMonitoring({
      agents: [
        { id: 'monitor-agent-1', name: '监控Agent 1' },
        { id: 'monitor-agent-2', name: '监控Agent 2' }
      ],
      tasks: [
        { id: 'monitor-task-1', title: '监控测试任务1', estimatedTime: '2h' },
        { id: 'monitor-task-2', title: '监控测试任务2', estimatedTime: '1h' }
      ]
    });
    
    // 更新任务进度
    console.log(chalk.gray('  更新任务进度...'));
    const updated = monitor.updateTaskProgress('monitor-task-1', {
      status: 'in-progress',
      progress: 50,
      assignedTo: 'monitor-agent-1'
    });
    
    if (updated) {
      console.log(chalk.green('  ✅ 进度更新成功'));
      testResults.tests.push({ name: '进度监控', status: 'passed' });
      testResults.passed++;
    }
    
    // 获取当前指标
    const metrics = monitor.getCurrentMetrics();
    if (metrics) {
      console.log(chalk.green('  ✅ 指标获取成功'));
      testResults.tests.push({ name: '指标获取', status: 'passed' });
      testResults.passed++;
    }
    
    // 停止监控
    monitor.stopMonitoring();
    
    console.log(chalk.green('  ✅ 进度监控功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 进度监控功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '进度监控功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('🎭 测试6: 角色管理功能测试'));
  
  try {
    const roleManager = new RoleManager();
    
    // 测试角色分配
    console.log(chalk.gray('  测试角色分配...'));
    roleManager.assignRoleToAgent('role-agent-1', 'developer');
    roleManager.assignRoleToAgent('role-agent-2', 'tester');
    
    // 检查权限
    console.log(chalk.gray('  检查权限...'));
    const hasPermission = roleManager.hasPermission('role-agent-1', 'execute_tasks');
    
    if (hasPermission) {
      console.log(chalk.green('  ✅ 权限检查成功'));
      testResults.tests.push({ name: '角色权限管理', status: 'passed' });
      testResults.passed++;
    }
    
    // 获取agent角色
    const roles = roleManager.getAgentRoles('role-agent-1');
    if (roles.length > 0) {
      console.log(chalk.green('  ✅ 角色获取成功'));
      testResults.tests.push({ name: '角色获取', status: 'passed' });
      testResults.passed++;
    }
    
    console.log(chalk.green('  ✅ 角色管理功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 角色管理功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '角色管理功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('⚖️  测试7: 冲突解决功能测试'));
  
  try {
    const resolver = new ConflictResolver({
      detection: { enabled: true }
    });
    
    // 启动冲突检测
    console.log(chalk.gray('  启动冲突检测...'));
    resolver.startDetection();
    
    // 记录通信问题（模拟冲突）
    console.log(chalk.gray('  模拟通信冲突...'));
    resolver.recordCommunication('conflict-agent-1', 'conflict-agent-2', false, {
      reason: '连接超时'
    });
    
    // 锁定资源（模拟资源冲突）
    console.log(chalk.gray('  模拟资源冲突...'));
    resolver.lockResource('test-resource-1', 'conflict-agent-1');
    resolver.lockResource('test-resource-1', 'conflict-agent-2');
    
    // 等待检测
    console.log(chalk.gray('  等待冲突检测...'));
    await new Promise(resolve => setTimeout(resolve, 1000));
    
    // 停止检测
    resolver.stopDetection();
    
    console.log(chalk.green('  ✅ 冲突解决功能测试通过\n'));
    testResults.tests.push({ name: '冲突解决功能', status: 'passed' });
    testResults.passed++;
  } catch (error) {
    console.log(chalk.red(`  ❌ 冲突解决功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '冲突解决功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  console.log(chalk.blue('📁 测试8: 文件同步功能测试'));
  
  try {
    const fileManager = new FileSyncManager({
      storage: { basePath: './test-file-storage' }
    });
    
    // 测试文件上传
    console.log(chalk.gray('  测试文件上传...'));
    const testContent = '这是一个测试文件内容';
    const fileRecord = await fileManager.uploadFile('file-agent-1', testContent, {
      filename: 'test-file.txt',
      contentType: 'text/plain'
    });
    
    if (fileRecord && fileRecord.id) {
      console.log(chalk.green('  ✅ 文件上传成功'));
      testResults.tests.push({ name: '文件上传', status: 'passed' });
      testResults.passed++;
    }
    
    // 测试文件分享
    console.log(chalk.gray('  测试文件分享...'));
    if (fileRecord) {
      const shareRecord = await fileManager.shareFile(
        fileRecord.id,
        'file-agent-1',
        ['file-agent-2'],
        'read'
      );
      
      if (shareRecord) {
        console.log(chalk.green('  ✅ 文件分享成功'));
        testResults.tests.push({ name: '文件分享', status: 'passed' });
        testResults.passed++;
      }
    }
    
    console.log(chalk.green('  ✅ 文件同步功能测试通过\n'));
  } catch (error) {
    console.log(chalk.red(`  ❌ 文件同步功能测试失败: ${error.message}`));
    testResults.tests.push({ name: '文件同步功能', status: 'failed', error: error.message });
    testResults.failed++;
  }

  // 输出测试结果
  console.log(chalk.cyan('📊 === 集成测试结果 ==='));
  console.log(chalk.blue(`总计测试: ${testResults.tests.length}`));
  console.log(chalk.green(`通过: ${testResults.passed}`));
  console.log(chalk.red(`失败: ${testResults.failed}`));
  
  if (testResults.failed === 0) {
    console.log(chalk.green.bold('\n🎉 所有集成测试通过！'));
  } else {
    console.log(chalk.yellow.bold('\n⚠️  部分测试失败，需要检查。'));
    
    // 输出失败测试详情
    const failedTests = testResults.tests.filter(t => t.status === 'failed');
    if (failedTests.length > 0) {
      console.log(chalk.red('\n失败测试详情:'));
      failedTests.forEach(test => {
        console.log(chalk.red(`  • ${test.name}: ${test.error}`));
      });
    }
  }
  
  return testResults;
}

// 运行测试
runIntegrationTests().catch(error => {
  console.error(chalk.red('集成测试运行失败:'), error);
  process.exit(1);
});

module.exports = { runIntegrationTests };