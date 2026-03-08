#!/usr/bin/env node

/**
 * Role Manager - 角色和权限管理系统
 * 管理agent角色、权限和职责分配
 */

const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');

class RoleManager extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      defaultRoles: {
        manager: {
          permissions: ['manage_team', 'assign_tasks', 'monitor_progress', 'resolve_conflicts'],
          responsibilities: ['团队协调', '任务分配', '进度监控', '冲突解决'],
          priority: 10
        },
        developer: {
          permissions: ['execute_tasks', 'request_help', 'report_progress'],
          responsibilities: ['执行任务', '请求帮助', '报告进度'],
          priority: 5
        },
        tester: {
          permissions: ['execute_tasks', 'report_issues', 'verify_completion'],
          responsibilities: ['执行测试', '报告问题', '验证完成'],
          priority: 5
        },
        observer: {
          permissions: ['view_progress', 'view_reports'],
          responsibilities: ['查看进度', '查看报告'],
          priority: 1
        }
      },
      roleHierarchy: {
        manager: ['developer', 'tester', 'observer'],
        developer: ['observer'],
        tester: ['observer'],
        observer: []
      },
      permissionValidation: {
        enabled: true,
        strictMode: false
      }
    });
    
    this.state = {
      roles: new Map(),
      agentRoles: new Map(),
      roleAssignments: new Map(),
      permissionCache: new Map(),
      auditLog: []
    };
    
    // 初始化默认角色
    this.initializeDefaultRoles();
    
    console.log(chalk.cyan('👥 角色管理器初始化完成'));
  }
  
  /**
   * 初始化默认角色
   */
  initializeDefaultRoles() {
    Object.entries(this.config.defaultRoles).forEach(([roleName, roleConfig]) => {
      this.addRole(roleName, roleConfig);
    });
    
    console.log(chalk.green(`✅ 已初始化 ${Object.keys(this.config.defaultRoles).length} 个默认角色`));
  }
  
  /**
   * 添加新角色
   */
  addRole(roleName, roleConfig) {
    if (this.state.roles.has(roleName)) {
      console.log(chalk.yellow(`⚠️  角色 "${roleName}" 已存在，将更新配置`));
    }
    
    const role = {
      name: roleName,
      permissions: roleConfig.permissions || [],
      responsibilities: roleConfig.responsibilities || [],
      priority: roleConfig.priority || 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      metadata: roleConfig.metadata || {}
    };
    
    this.state.roles.set(roleName, role);
    
    // 清除权限缓存
    this.state.permissionCache.clear();
    
    this.logAudit('role_added', { roleName, permissions: role.permissions.length });
    
    console.log(chalk.green(`✅ 添加角色: ${roleName} (${role.permissions.length}个权限)`));
    return role;
  }
  
  /**
   * 删除角色
   */
  removeRole(roleName) {
    if (!this.state.roles.has(roleName)) {
      console.log(chalk.red(`❌ 角色 "${roleName}" 不存在`));
      return false;
    }
    
    // 检查是否有agent使用此角色
    let agentsUsingRole = [];
    this.state.agentRoles.forEach((roles, agentId) => {
      if (roles.includes(roleName)) {
        agentsUsingRole.push(agentId);
      }
    });
    
    if (agentsUsingRole.length > 0) {
      console.log(chalk.yellow(`⚠️  角色 "${roleName}" 被 ${agentsUsingRole.length} 个agent使用，无法删除`));
      return false;
    }
    
    this.state.roles.delete(roleName);
    
    // 清除权限缓存
    this.state.permissionCache.clear();
    
    this.logAudit('role_removed', { roleName });
    
    console.log(chalk.green(`✅ 删除角色: ${roleName}`));
    return true;
  }
  
  /**
   * 为agent分配角色
   */
  assignRoleToAgent(agentId, roleName) {
    if (!this.state.roles.has(roleName)) {
      console.log(chalk.red(`❌ 角色 "${roleName}" 不存在`));
      return false;
    }
    
    let agentRoles = this.state.agentRoles.get(agentId) || [];
    
    // 检查是否已分配此角色
    if (agentRoles.includes(roleName)) {
      console.log(chalk.yellow(`⚠️  Agent "${agentId}" 已拥有角色 "${roleName}"`));
      return true;
    }
    
    // 添加角色
    agentRoles.push(roleName);
    this.state.agentRoles.set(agentId, agentRoles);
    
    // 更新角色分配记录
    this.updateRoleAssignments(agentId, roleName, 'assigned');
    
    // 清除该agent的权限缓存
    this.state.permissionCache.delete(agentId);
    
    this.logAudit('role_assigned', { agentId, roleName });
    
    console.log(chalk.green(`✅ 为Agent "${agentId}" 分配角色: ${roleName}`));
    
    this.emit('roleAssigned', { agentId, roleName });
    return true;
  }
  
  /**
   * 移除agent的角色
   */
  removeRoleFromAgent(agentId, roleName) {
    let agentRoles = this.state.agentRoles.get(agentId);
    if (!agentRoles || !agentRoles.includes(roleName)) {
      console.log(chalk.yellow(`⚠️  Agent "${agentId}" 没有角色 "${roleName}"`));
      return false;
    }
    
    // 移除角色
    agentRoles = agentRoles.filter(role => role !== roleName);
    this.state.agentRoles.set(agentId, agentRoles);
    
    // 更新角色分配记录
    this.updateRoleAssignments(agentId, roleName, 'removed');
    
    // 清除该agent的权限缓存
    this.state.permissionCache.delete(agentId);
    
    this.logAudit('role_removed_from_agent', { agentId, roleName });
    
    console.log(chalk.green(`✅ 从Agent "${agentId}" 移除角色: ${roleName}`));
    
    this.emit('roleRemoved', { agentId, roleName });
    return true;
  }
  
  /**
   * 更新角色分配记录
   */
  updateRoleAssignments(agentId, roleName, action) {
    const assignmentId = `${agentId}-${roleName}`;
    const assignment = {
      agentId,
      roleName,
      action,
      timestamp: new Date().toISOString(),
      previousRoles: this.state.agentRoles.get(agentId) || []
    };
    
    this.state.roleAssignments.set(assignmentId, assignment);
  }
  
  /**
   * 检查agent是否有权限
   */
  hasPermission(agentId, permission) {
    // 检查缓存
    const cacheKey = `${agentId}-${permission}`;
    if (this.state.permissionCache.has(cacheKey)) {
      return this.state.permissionCache.get(cacheKey);
    }
    
    const agentRoles = this.state.agentRoles.get(agentId) || [];
    let hasPerm = false;
    
    // 检查每个角色是否有权限
    for (const roleName of agentRoles) {
      const role = this.state.roles.get(roleName);
      if (role && role.permissions.includes(permission)) {
        hasPerm = true;
        break;
      }
      
      // 检查角色层次结构中的继承权限
      if (this.config.roleHierarchy[roleName]) {
        for (const inheritedRole of this.config.roleHierarchy[roleName]) {
          const inherited = this.state.roles.get(inheritedRole);
          if (inherited && inherited.permissions.includes(permission)) {
            hasPerm = true;
            break;
          }
        }
      }
      
      if (hasPerm) break;
    }
    
    // 缓存结果
    this.state.permissionCache.set(cacheKey, hasPerm);
    
    return hasPerm;
  }
  
  /**
   * 验证权限（带错误信息）
   */
  validatePermission(agentId, permission, operation = '') {
    const hasPerm = this.hasPermission(agentId, permission);
    
    if (!hasPerm && this.config.permissionValidation.strictMode) {
      const agentRoles = this.state.agentRoles.get(agentId) || [];
      const roleNames = agentRoles.join(', ') || '无角色';
      
      const error = new Error(
        `权限拒绝: Agent "${agentId}" (角色: ${roleNames}) 没有权限 "${permission}"` +
        (operation ? ` 执行操作: ${operation}` : '')
      );
      error.code = 'PERMISSION_DENIED';
      error.agentId = agentId;
      error.permission = permission;
      error.agentRoles = agentRoles;
      
      throw error;
    }
    
    return hasPerm;
  }
  
  /**
   * 获取agent的所有权限
   */
  getAgentPermissions(agentId) {
    const agentRoles = this.state.agentRoles.get(agentId) || [];
    const permissions = new Set();
    
    agentRoles.forEach(roleName => {
      const role = this.state.roles.get(roleName);
      if (role) {
        role.permissions.forEach(perm => permissions.add(perm));
      }
      
      // 添加继承权限
      if (this.config.roleHierarchy[roleName]) {
        this.config.roleHierarchy[roleName].forEach(inheritedRole => {
          const inherited = this.state.roles.get(inheritedRole);
          if (inherited) {
            inherited.permissions.forEach(perm => permissions.add(perm));
          }
        });
      }
    });
    
    return Array.from(permissions);
  }
  
  /**
   * 获取agent的角色信息
   */
  getAgentRoles(agentId) {
    const roleNames = this.state.agentRoles.get(agentId) || [];
    const roles = [];
    
    roleNames.forEach(roleName => {
      const role = this.state.roles.get(roleName);
      if (role) {
        roles.push({
          name: role.name,
          permissions: role.permissions,
          responsibilities: role.responsibilities,
          priority: role.priority,
          metadata: role.metadata
        });
      }
    });
    
    // 按优先级排序
    roles.sort((a, b) => b.priority - a.priority);
    
    return roles;
  }
  
  /**
   * 获取所有角色
   */
  getAllRoles() {
    const roles = [];
    this.state.roles.forEach((role, roleName) => {
      roles.push({
        name: roleName,
        permissions: role.permissions,
        responsibilities: role.responsibilities,
        priority: role.priority,
        agentCount: this.getAgentsWithRole(roleName).length,
        createdAt: role.createdAt,
        updatedAt: role.updatedAt
      });
    });
    
    // 按优先级排序
    roles.sort((a, b) => b.priority - a.priority);
    
    return roles;
  }
  
  /**
   * 获取拥有特定角色的agents
   */
  getAgentsWithRole(roleName) {
    const agents = [];
    
    this.state.agentRoles.forEach((roles, agentId) => {
      if (roles.includes(roleName)) {
        agents.push(agentId);
      }
    });
    
    return agents;
  }
  
  /**
   * 根据技能推荐角色
   */
  recommendRolesForSkills(skills) {
    const recommendations = [];
    
    this.state.roles.forEach((role, roleName) => {
      const roleSkills = role.metadata.skills || [];
      const matchingSkills = skills.filter(skill => 
        roleSkills.some(roleSkill => 
          roleSkill.toLowerCase().includes(skill.toLowerCase()) ||
          skill.toLowerCase().includes(roleSkill.toLowerCase())
        )
      );
      
      if (matchingSkills.length > 0) {
        const matchScore = matchingSkills.length / Math.max(roleSkills.length, 1);
        recommendations.push({
          role: roleName,
          matchScore: matchScore.toFixed(2),
          matchingSkills: matchingSkills,
          totalSkills: roleSkills.length,
          priority: role.priority
        });
      }
    });
    
    // 按匹配分数和优先级排序
    recommendations.sort((a, b) => {
      if (b.matchScore !== a.matchScore) {
        return b.matchScore - a.matchScore;
      }
      return b.priority - a.priority;
    });
    
    return recommendations;
  }
  
  /**
   * 创建自定义角色
   */
  createCustomRole(baseRoleName, customizations) {
    const baseRole = this.state.roles.get(baseRoleName);
    if (!baseRole) {
      console.log(chalk.red(`❌ 基础角色 "${baseRoleName}" 不存在`));
      return null;
    }
    
    const customRoleName = `custom_${baseRoleName}_${Date.now()}`;
    const customRole = {
      ...baseRole,
      name: customRoleName,
      permissions: [...baseRole.permissions, ...(customizations.additionalPermissions || [])],
      responsibilities: [...baseRole.responsibilities, ...(customizations.additionalResponsibilities || [])],
      metadata: {
        ...baseRole.metadata,
        ...customizations.metadata,
        baseRole: baseRoleName,
        isCustom: true
      },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    // 移除指定的权限
    if (customizations.removePermissions) {
      customRole.permissions = customRole.permissions.filter(
        perm => !customizations.removePermissions.includes(perm)
      );
    }
    
    this.addRole(customRoleName, customRole);
    
    console.log(chalk.green(`✅ 创建自定义角色: ${customRoleName} (基于 ${baseRoleName})`));
    return customRole;
  }
  
  /**
   * 导出角色配置
   */
  exportRoles() {
    const exportData = {
      roles: {},
      agentAssignments: {},
      config: this.config,
      exportTime: new Date().toISOString()
    };
    
    // 导出角色定义
    this.state.roles.forEach((role, roleName) => {
      exportData.roles[roleName] = {
        permissions: role.permissions,
        responsibilities: role.responsibilities,
        priority: role.priority,
        metadata: role.metadata
      };
    });
    
    // 导出agent角色分配
    this.state.agentRoles.forEach((roles, agentId) => {
      exportData.agentAssignments[agentId] = roles;
    });
    
    return exportData;
  }
  
  /**
   * 导入角色配置
   */
  importRoles(importData) {
    if (!importData.roles || typeof importData.roles !== 'object') {
      console.log(chalk.red('❌ 导入数据格式错误: 缺少roles字段'));
      return false;
    }
    
    let importedCount = 0;
    
    // 导入角色定义
    Object.entries(importData.roles).forEach(([roleName, roleConfig]) => {
      this.addRole(roleName, roleConfig);
      importedCount++;
    });
    
    // 导入agent角色分配
    if (importData.agentAssignments) {
      Object.entries(importData.agentAssignments).forEach(([agentId, roles]) => {
        roles.forEach(roleName => {
          this.assignRoleToAgent(agentId, roleName);
        });
      });
    }
    
    console.log(chalk.green(`✅ 导入完成: ${importedCount} 个角色`));
    return true;
  }
  
  /**
   * 记录审计日志
   */
  logAudit(action, data) {
    const logEntry = {
      action,
      data,
      timestamp: new Date().toISOString(),
      user: 'system' // 在实际使用中应该记录操作用户
    };
    
    this.state.auditLog.push(logEntry);
    
    // 保持审计日志大小
    if (this.state.auditLog.length > 1000) {
      this.state.auditLog = this.state.auditLog.slice(-1000);
    }
    
    this.emit('auditLog', logEntry);
  }
  
  /**
   * 获取审计日志
   */
  getAuditLog(limit = 100) {
    return this.state.auditLog.slice(-limit);
  }
  
  /**
   * 清除审计日志
   */
  clearAuditLog() {
    const count = this.state.auditLog.length;
    this.state.auditLog = [];
    console.log(chalk.yellow(`🗑️  已清除 ${count} 条审计日志`));
    return count;
  }
  
  /**
   * 获取统计信息
   */
  getStats() {
    return {
      totalRoles: this.state.roles.size,
      totalAgents: this.state.agentRoles.size,
      totalAssignments: this.state.roleAssignments.size,
      auditLogEntries: this.state.auditLog.length,
      permissionCacheSize: this.state.permissionCache.size
    };
  }
}

module.exports = RoleManager;

// 命令行接口
if (require.main === module) {
  const roleManager = new RoleManager();
  
  // 示例使用
  console.log(chalk.cyan('\n🎭 角色管理器示例\n'));
  
  // 添加示例agent
  roleManager.assignRoleToAgent('agent1', 'manager');
  roleManager.assignRoleToAgent('agent2', 'developer');
  roleManager.assignRoleToAgent('agent3', 'tester');
  
  // 检查权限
  console.log(chalk.blue('权限检查:'));
  console.log('Agent1 (经理) 有 manage_team 权限:', roleManager.hasPermission('agent1', 'manage_team'));
  console.log('Agent2 (开发) 有 manage_team 权限:', roleManager