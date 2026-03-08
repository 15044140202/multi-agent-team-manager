#!/usr/bin/env node

/**
 * File Sync Manager - 文件同步管理系统
 * 管理agents之间的文件共享和同步
 */

const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const EventEmitter = require('events');
const chalk = require('chalk');
const _ = require('lodash');

class FileSyncManager extends EventEmitter {
  constructor(config = {}) {
    super();
    
    this.config = _.defaultsDeep(config, {
      storage: {
        basePath: './file-sync-storage',
        maxFileSize: 10 * 1024 * 1024, // 10MB
        cleanupInterval: 3600000, // 1小时
        maxStorageAge: 7 * 24 * 3600000 // 7天
      },
      sync: {
        enabled: true,
        strategy: 'push', // push, pull, hybrid
        conflictResolution: 'version', // version, timestamp, manual
        compression: true,
        encryption: false
      },
      sharing: {
        enabled: true,
        defaultPermissions: 'read', // read, write, admin
        expiration: 24 * 3600000 // 24小时
      },
      notification: {
        enabled: true,
        onUpload: true,
        onDownload: true,
        onConflict: true
      }
    });
    
    this.state = {
      files: new Map(),
      shares: new Map(),
      syncSessions: new Map(),
      agentFiles: new Map(),
      stats: {
        filesUploaded: 0,
        filesDownloaded: 0,
        syncSessions: 0,
        conflictsDetected: 0,
        conflictsResolved: 0,
        totalStorageUsed: 0
      }
    };
    
    // 确保存储目录存在
    this.ensureStorageDirectory();
    
    console.log(chalk.cyan('📁 文件同步管理器初始化完成'));
  }
  
  /**
   * 确保存储目录存在
   */
  async ensureStorageDirectory() {
    try {
      await fs.mkdir(this.config.storage.basePath, { recursive: true });
      console.log(chalk.green(`✅ 存储目录已创建: ${this.config.storage.basePath}`));
    } catch (error) {
      console.log(chalk.red(`❌ 创建存储目录失败: ${error.message}`));
    }
  }
  
  /**
   * 上传文件
   */
  async uploadFile(agentId, fileData, options = {}) {
    const {
      filename,
      content,
      contentType = 'application/octet-stream',
      metadata = {},
      shareWith = [],
      permissions = this.config.sharing.defaultPermissions
    } = options;
    
    // 验证文件大小
    const fileSize = Buffer.byteLength(content);
    if (fileSize > this.config.storage.maxFileSize) {
      throw new Error(`文件大小超过限制: ${fileSize} > ${this.config.storage.maxFileSize}`);
    }
    
    // 生成文件ID和路径
    const fileId = this.generateFileId(filename, agentId);
    const filePath = path.join(this.config.storage.basePath, fileId);
    
    // 计算文件哈希
    const fileHash = this.calculateHash(content);
    
    // 检查是否已存在相同文件
    const existingFile = await this.findFileByHash(fileHash);
    if (existingFile && this.config.sync.compression) {
      console.log(chalk.yellow(`⚠️  文件已存在，使用现有文件: ${existingFile.filename}`));
      
      // 更新文件元数据
      existingFile.uploadedBy.push(agentId);
      existingFile.uploadedAt.push(new Date().toISOString());
      existingFile.metadata = { ...existingFile.metadata, ...metadata };
      
      this.state.files.set(existingFile.id, existingFile);
      
      // 记录agent文件关联
      this.recordAgentFile(agentId, existingFile.id);
      
      this.state.stats.filesUploaded++;
      
      this.emit('fileReused', {
        fileId: existingFile.id,
        agentId,
        filename: existingFile.filename,
        existingHash: fileHash
      });
      
      return existingFile;
    }
    
    // 保存文件
    try {
      await fs.writeFile(filePath, content);
    } catch (error) {
      throw new Error(`保存文件失败: ${error.message}`);
    }
    
    // 创建文件记录
    const fileRecord = {
      id: fileId,
      filename,
      filePath,
      fileHash,
      fileSize,
      contentType,
      uploadedBy: [agentId],
      uploadedAt: [new Date().toISOString()],
      metadata: {
        ...metadata,
        originalAgent: agentId,
        uploadTimestamp: new Date().toISOString()
      },
      versions: [{
        version: 1,
        hash: fileHash,
        timestamp: new Date().toISOString(),
        uploadedBy: agentId
      }],
      currentVersion: 1,
      accessCount: 0,
      lastAccessed: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };
    
    // 保存文件记录
    this.state.files.set(fileId, fileRecord);
    
    // 记录agent文件关联
    this.recordAgentFile(agentId, fileId);
    
    // 更新统计
    this.state.stats.filesUploaded++;
    this.state.stats.totalStorageUsed += fileSize;
    
    // 发送通知
    if (this.config.notification.onUpload) {
      this.notifyFileUpload(agentId, fileRecord);
    }
    
    // 分享文件（如果指定了分享对象）
    if (shareWith.length > 0) {
      await this.shareFile(fileId, agentId, shareWith, permissions);
    }
    
    this.emit('fileUploaded', {
      fileId,
      agentId,
      filename,
      fileSize,
      fileHash
    });
    
    console.log(chalk.green(`✅ 文件上传成功: ${filename} (${this.formatFileSize(fileSize)})`));
    
    return fileRecord;
  }
  
  /**
   * 下载文件
   */
  async downloadFile(fileId, agentId) {
    const fileRecord = this.state.files.get(fileId);
    if (!fileRecord) {
      throw new Error(`文件不存在: ${fileId}`);
    }
    
    // 检查权限
    if (!this.hasFileAccess(fileId, agentId)) {
      throw new Error(`Agent ${agentId} 没有访问文件 ${fileId} 的权限`);
    }
    
    // 读取文件内容
    let content;
    try {
      content = await fs.readFile(fileRecord.filePath);
    } catch (error) {
      throw new Error(`读取文件失败: ${error.message}`);
    }
    
    // 更新访问统计
    fileRecord.accessCount++;
    fileRecord.lastAccessed = new Date().toISOString();
    this.state.files.set(fileId, fileRecord);
    
    // 更新统计
    this.state.stats.filesDownloaded++;
    
    // 发送通知
    if (this.config.notification.onDownload) {
      this.notifyFileDownload(agentId, fileRecord);
    }
    
    this.emit('fileDownloaded', {
      fileId,
      agentId,
      filename: fileRecord.filename,
      fileSize: fileRecord.fileSize
    });
    
    console.log(chalk.blue(`📥 文件下载: ${fileRecord.filename} -> Agent ${agentId}`));
    
    return {
      ...fileRecord,
      content
    };
  }
  
  /**
   * 分享文件
   */
  async shareFile(fileId, ownerId, agentIds, permissions = this.config.sharing.defaultPermissions) {
    const fileRecord = this.state.files.get(fileId);
    if (!fileRecord) {
      throw new Error(`文件不存在: ${fileId}`);
    }
    
    // 检查所有者权限
    if (!fileRecord.uploadedBy.includes(ownerId)) {
      throw new Error(`Agent ${ownerId} 不是文件所有者`);
    }
    
    const shareId = `share_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    const expiresAt = new Date(Date.now() + this.config.sharing.expiration).toISOString();
    
    const shareRecord = {
      id: shareId,
      fileId,
      ownerId,
      agentIds,
      permissions,
      createdAt: new Date().toISOString(),
      expiresAt,
      isActive: true
    };
    
    this.state.shares.set(shareId, shareRecord);
    
    // 为每个agent记录文件访问权限
    agentIds.forEach(agentId => {
      this.recordAgentFile(agentId, fileId);
    });
    
    this.emit('fileShared', {
      shareId,
      fileId,
      ownerId,
      agentIds,
      permissions,
      expiresAt
    });
    
    console.log(chalk.green(`🤝 文件分享: ${fileRecord.filename} -> ${agentIds.length} 个agent`));
    
    return shareRecord;
  }
  
  /**
   * 同步文件
   */
  async syncFiles(sourceAgentId, targetAgentId, options = {}) {
    const {
      direction = 'bidirectional', // unidirectional, bidirectional
      fileFilter = null,
      conflictStrategy = this.config.sync.conflictResolution
    } = options;
    
    const syncId = `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
    
    console.log(chalk.cyan(`🔄 开始文件同步: ${sourceAgentId} <-> ${targetAgentId}`));
    
    // 获取agents的文件列表
    const sourceFiles = this.getAgentFiles(sourceAgentId);
    const targetFiles = this.getAgentFiles(targetAgentId);
    
    // 找出需要同步的文件
    const filesToSync = this.findFilesToSync(sourceFiles, targetFiles, direction, fileFilter);
    
    if (filesToSync.length === 0) {
      console.log(chalk.yellow('⚠️  没有需要同步的文件'));
      return { syncId, syncedFiles: [], conflicts: [] };
    }
    
    const syncSession = {
      id: syncId,
      sourceAgentId,
      targetAgentId,
      direction,
      filesToSync,
      status: 'in-progress',
      startedAt: new Date().toISOString(),
      completedAt: null,
      syncedFiles: [],
      conflicts: []
    };
    
    this.state.syncSessions.set(syncId, syncSession);
    this.state.stats.syncSessions++;
    
    // 执行同步
    const results = await this.executeSync(syncSession, conflictStrategy);
    
    // 更新会话状态
    syncSession.status = 'completed';
    syncSession.completedAt = new Date().toISOString();
    syncSession.syncedFiles = results.syncedFiles;
    syncSession.conflicts = results.conflicts;
    
    this.state.syncSessions.set(syncId, syncSession);
    
    this.emit('syncCompleted', syncSession);
    
    console.log(chalk.green(`✅ 同步完成: ${results.syncedFiles.length} 个文件，${results.conflicts.length} 个冲突`));
    
    return syncSession;
  }
  
  /**
   * 执行同步
   */
  async executeSync(syncSession, conflictStrategy) {
    const { filesToSync, sourceAgentId, targetAgentId } = syncSession;
    const syncedFiles = [];
    const conflicts = [];
    
    for (const fileInfo of filesToSync) {
      try {
        const result = await this.syncSingleFile(fileInfo, sourceAgentId, targetAgentId, conflictStrategy);
        
        if (result.conflict) {
          conflicts.push(result);
        } else {
          syncedFiles.push(result);
        }
      } catch (error) {
        console.log(chalk.red(`❌ 同步文件失败 ${fileInfo.fileId}: ${error.message}`));
        
        conflicts.push({
          fileId: fileInfo.fileId,
          filename: fileInfo.filename,
          error: error.message,
          resolved: false
        });
      }
    }
    
    return { syncedFiles, conflicts };
  }
  
  /**
   * 同步单个文件
   */
  async syncSingleFile(fileInfo, sourceAgentId, targetAgentId, conflictStrategy) {
    const { fileId, action } = fileInfo;
    const fileRecord = this.state.files.get(fileId);
    
    if (!fileRecord) {
      throw new Error(`文件不存在: ${fileId}`);
    }
    
    switch (action) {
      case 'copy_to_target':
        // 从源复制到目标
        await this.ensureAgentHasFile(targetAgentId, fileId);
        return {
          fileId,
          filename: fileRecord.filename,
          action: 'copied',
          from: sourceAgentId,
          to: targetAgentId,
          conflict: false
        };
        
      case 'copy_to_source':
        // 从目标复制到源
        await this.ensureAgentHasFile(sourceAgentId, fileId);
        return {
          fileId,
          filename: fileRecord.filename,
          action: 'copied',
          from: targetAgentId,
          to: sourceAgentId,
          conflict: false
        };
        
      case 'merge':
        // 需要合并，检测冲突
        return await this.handleFileMerge(fileRecord, sourceAgentId, targetAgentId, conflictStrategy);
        
      default:
        throw new Error(`未知的同步动作: ${action}`);
    }
  }
  
  /**
   * 处理文件合并
   */
  async handleFileMerge(fileRecord, agent1Id, agent2Id, conflictStrategy) {
    // 获取两个agent的文件版本
    const agent1Version = this.getAgentFileVersion(agent1Id, fileRecord.id);
    const agent2Version = this.getAgentFileVersion(agent2Id, fileRecord.id);
    
    // 检查是否有冲突
    if (agent1Version.hash === agent2Version.hash) {
      // 没有冲突，文件相同
      return {
        fileId: fileRecord.id,
        filename: fileRecord.filename,
        action: 'no_change',
        agents: [agent1Id, agent2Id],
        conflict: false
      };
    }
    
    // 检测到冲突
    this.state.stats.conflictsDetected++;
    
    const conflict = {
      fileId: fileRecord.id,
      filename: fileRecord.filename,
      agent1: {
        id: agent1Id,
        version: agent1Version.version,
        hash: agent1Version.hash,
        timestamp: agent1Version.timestamp
      },
      agent2: {
        id: agent2Id,
        version: agent2Version.version,
        hash: agent2Version.hash,
        timestamp: agent2Version.timestamp
      },
      detectedAt: new Date().toISOString(),
      strategy: conflictStrategy,
      resolved: false
    };
    
    // 根据策略解决冲突
    let resolution;
    switch (conflictStrategy) {
      case 'version':
        resolution = this.resolveConflictByVersion(conflict);
        break;
      case 'timestamp':
        resolution = this.resolveConflictByTimestamp(conflict);
        break;
      case 'manual':
        resolution = this.resolveConflictManually(conflict);
        break;
      default:
        resolution = this.resolveConflictByVersion(conflict);
    }
    
    if (resolution) {
      conflict.resolved = true;
      conflict.resolution = resolution;
      conflict.resolvedAt = new Date().toISOString();
      
      this.state.stats.conflictsResolved++;
      
      // 发送通知
      if (this.config.notification.onConflict) {
        this.notifyConflictResolved(conflict);
      }
      
      return {
        fileId: fileRecord.id,
        filename: fileRecord.filename,
        action: 'merged',
        conflict: true,
        resolution
      };
    }
    
    return {
      fileId: fileRecord.id,
      filename: fileRecord.filename,
      action: 'conflict',
      conflict: true,
      requiresManualResolution: true
    };
  }
  
  /**
   * 通过版本解决冲突
   */
  resolveConflictByVersion(conflict) {
    const { agent1, agent2 } = conflict;
    
    // 选择版本号更高的
    if (agent1.version > agent2.version) {
      return {
        winningAgent: agent1.id,
        winningVersion: agent1.version,
        strategy: 'version',
        description: `选择版本更高的文件 (${agent1.version} > ${agent2.version})`
      };
    } else if (agent2.version > agent1.version) {
      return {
        winningAgent: agent2.id,
        winningVersion: agent2.version,
        strategy: 'version',
        description: `选择版本更高的文件 (${agent2.version} > ${agent1.version})`
      };
    } else {
      // 版本相同，回退到时间戳
      return this.resolveConflictByTimestamp(conflict);
    }
  }
  
  /**
   * 通过时间戳解决冲突
   */
  resolveConflictByTimestamp(conflict) {
    const { agent1, agent2 } = conflict;
    const time1 = new Date(agent1.timestamp);
    const time2 = new Date(agent2.timestamp);
    
    // 选择时间戳更新的
    if (time1 > time2) {
      return {
        winningAgent: agent1.id,
        winningTimestamp: agent1.timestamp,
        strategy: 'timestamp',
        description: `选择时间戳更新的文件`
      };
    } else {
      return {
        winningAgent: agent2.id,
        winningTimestamp: agent2.timestamp,
        strategy: 'timestamp',
        description: `选择时间戳更新的文件`
      };
    }
  }
  
  /**
   * 手动解决冲突
   */
  resolveConflictManually(conflict) {
    // 标记为需要手动解决
    return {
      requiresManualResolution: true,
      strategy: 'manual',
      description: '需要手动解决冲突'
    };
  }
  
  /**
   * 确保agent拥有文件访问权限
   */
  async ensureAgentHasFile(agentId, fileId) {
    if (!this.hasFileAccess(fileId, agentId)) {
      // 分享文件给agent
