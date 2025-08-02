<template>
  <div class="backup-manager">
    <!-- 加载动画遮罩 -->
    <div v-if="isLoadingFolder" class="loading-overlay">
      <div class="loading-spinner">
        <div class="spinner"></div>
        <p class="loading-text">正在处理文件夹...</p>
      </div>
    </div>

    <div class="header">
      <h1>备份任务管理</h1>
      <div class="system-status">
        <span class="status-indicator online"></span>
        <span class="status-text">系统正常运行中</span>
      </div>
    </div>

    <!-- 控制区卡片 -->
    <div class="control-card">
      <div class="controls">
        <!-- 源目录选择 -->
        <input
          type="file"
          id="sourceFolderInput"
          ref="sourceFolderInput"
          webkitdirectory
          directory
          @change="handleSourceFolderSelect"
          class="hidden"
        />
        <button @click="selectSourceFolder" class="btn primary">
          选择源目录
        </button>

        <!-- 目标盘选择 -->
        <div class="disk-selector">
          <label>目标磁盘:</label>
          <select
            v-model="selectedDiskId"
            class="select-control"
            @change="onDiskChange"
            :disabled="!disksLoaded"
          >
            <option value="">-- 选择目标磁盘 --</option>
            <option
              v-for="disk in disks"
              :key="disk.diskId"
              :value="disk.diskId"
            >
              {{ disk.name || disk.serialNumber || disk.diskId }} (可用:
              {{ formatSize(disk.availableCapacity) }})
            </option>
          </select>
        </div>

        <!-- 备份模式选择 -->
        <div class="backup-mode-selector">
          <label>备份模式:</label>
          <select v-model="form.backupMode" class="select-control">
            <option value="COPY">复制（保留源文件）</option>
            <option value="MOVE">移动（删除源文件）</option>
          </select>
        </div>

        <!-- 操作按钮 -->
        <button
          @click="startBackup"
          :disabled="!isBackupReady || isBackingUp"
          :class="[
            'btn',
            'accent',
            { disabled: !isBackupReady || isBackingUp, loading: isBackingUp },
          ]"
        >
          <span v-if="!isBackingUp">开始备份</span>
          <span v-if="isBackingUp"> <i class="spinner"></i> 备份中... </span>
        </button>

        <button
          @click="refresh"
          :disabled="!form.sourcePath && !selectedDiskId"
          class="btn default"
        >
          刷新
        </button>
      </div>

      <!-- 路径显示区域 -->
      <div class="path-display-container">
        <div
          class="path-item source-path"
          v-if="form.sourcePath"
          @click="setCurrentView('source')"
          :class="{ active: currentViewType === 'source' }"
        >
          <div class="path-label">源目录</div>
          <div class="path-value">{{ formatPath(form.sourcePath) }}</div>
        </div>
        <div
          class="path-item target-path"
          v-if="selectedDisk"
          @click="setCurrentView('target')"
          :class="{ active: currentViewType === 'target' }"
        >
          <div class="path-label">目标磁盘</div>
          <div class="path-value">
            {{ selectedDisk.name || selectedDisk.diskId }} (可用:
            {{ formatSize(selectedDisk.availableCapacity) }})
          </div>
        </div>
      </div>

      <!-- 敏感关键词设置 -->
      <div class="sensitive-settings">
        <label>敏感关键词:</label>
        <input
          type="text"
          v-model="sensitiveKeywords"
          placeholder="使用 | 分隔多个关键词（如：秘密|隐私）"
          class="keyword-input"
        />
        <button @click="saveSensitiveKeywords" class="btn small">保存</button>
      </div>
    </div>

    <!-- 消息提示 -->
    <div v-if="backupMessage" class="message-alert" :class="backupMessageType">
      <i class="icon" :class="messageIcon"></i>
      <span class="message-text">{{ backupMessage }}</span>
    </div>

    <!-- 主内容区 -->
    <div class="main-content">
      <!-- 文件列表树视图 -->
      <div class="content-card tree-view">
        <div class="card-header">
          <h2>
            {{
              currentViewType === "source"
                ? "源目录文件结构"
                : "目标目录文件结构"
            }}
          </h2>
          <div class="view-stats">
            <span v-if="rootNode">
              目录数: {{ countDirectories(rootNode) }}
            </span>
          </div>
        </div>
        <div class="card-body">
          <div class="tree-container">
            <ul v-if="rootNode">
              <TreeNode
                ref="fileTree"
                :node="rootNode"
                :sensitive-keywords="sensitiveKeywords"
                :checked-keys="checkedKeys"
                :check-strictly="true"
                :only-leaf="false"
                @check="handleNodeCheck"
                @node-expand-request="loadNodeChildren"
              />
            </ul>
            <div v-else class="empty-state">
              <i class="empty-icon"></i>
              <p>
                {{
                  (currentViewType === "source" && form.sourcePath) ||
                  (currentViewType === "target" && selectedDiskId)
                    ? "加载目录失败，请点击刷新重试"
                    : `请选择${
                        currentViewType === "source" ? "源" : "目标"
                      }目录`
                }}
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- 选中文件详情 -->
      <div class="content-card file-details" v-if="selectedNode">
        <div class="card-header">
          <h2>文件详情</h2>
        </div>
        <div class="card-body">
          <div class="detail-item">
            <span class="detail-label">名称:</span>
            <span class="detail-value">{{ selectedNode.name }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">路径:</span>
            <span class="detail-value">{{
              formatPath(selectedNode.path)
            }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">类型:</span>
            <span class="detail-value">{{
              selectedNode.isDirectory ? "目录" : "文件"
            }}</span>
          </div>
          <div class="detail-item" v-if="!selectedNode.isDirectory">
            <span class="detail-label">大小:</span>
            <span class="detail-value">{{
              formatSize(selectedNode.size)
            }}</span>
          </div>
          <div class="detail-item">
            <span class="detail-label">修改时间:</span>
            <span class="detail-value">{{
              formatTime(selectedNode.lastModified)
            }}</span>
          </div>
          <div
            class="detail-item sensitive-indicator"
            v-if="!selectedNode.isDirectory && selectedNode.isSensitive"
          >
            <i class="warning-icon"></i>
            <span class="indicator-text">敏感文件（包含关键词）</span>
          </div>
        </div>
      </div>
    </div>

    <!-- 备份进度条 -->
    <div v-if="progress > 0" class="progress-container">
      <div class="progress-header">
        <span class="progress-label">备份进度</span>
        <span class="progress-percentage">{{ Math.round(progress) }}%</span>
      </div>
      <div class="progress-bar">
        <div
          class="progress-fill"
          :style="{ width: `${progress}%` }"
          :class="{ completed: progress >= 100 }"
        ></div>
      </div>
      <div class="progress-status">
        <span class="status-text">
          {{
            progress >= 100
              ? "备份已完成"
              : `正在备份... ${Math.round(progress)}%`
          }}
        </span>
      </div>
    </div>
  </div>
</template>
<script lang="ts">
import { defineComponent, ref, computed, onMounted, watch } from "vue";
import TreeNode from "../components/TreeNode.vue";
import { useBackupStore } from "@/store/backupStore";
import { backupApi, configApi, diskApi } from "@/api";
import { ElMessage } from "element-plus";

export default defineComponent({
  components: { TreeNode },
  setup() {
    const backupStore = useBackupStore();

    // Form state
    const form = ref({
      sourceDiskId: "",
      sourcePath: "",
      targetDiskId: "",
      backupMode: "COPY" as "COPY" | "MOVE",
    });

    // Disk-related
    const disks = ref<any[]>([]);
    const selectedDiskId = ref("");
    const disksLoaded = ref(false);

    // Current view type
    const currentViewType = ref<"source" | "target">("source");

    // Other states
    const sensitiveKeywords = ref("");
    const rootNode = ref<any>(null);
    const selectedNode = ref<any>(null);
    const isBackingUp = ref(false);
    const progress = ref(0);
    const backupMessage = ref("");
    const backupMessageType = ref<"success" | "error" | "info">("info");
    const checkedKeys = ref<string[]>([]);
    const isLoadingFolder = ref(false);

    // Refs
    const fileTree = ref(null);
    const sourceFolderInput = ref(null);

    // Path validation states
    const isValidSourcePath = ref(false);
    const isValidSourceDiskId = ref(false);
    const isValidTargetDiskId = ref(false);

    // Computed: Selected disk
    const selectedDisk = computed(() => {
      return (
        disks.value.find((disk) => disk.diskId === selectedDiskId.value) || null
      );
    });

    onMounted(() => {
      fetchDisks();
      form.value.sourcePath = backupStore.sourcePath || "";
      validatePaths();
      fetchSensitiveKeywords();
      if (form.value.sourcePath) loadCurrentDirectory();
    });

    // Normalize path
    const normalizePath = (path: string): string => {
      path = path.replace(/\/+/g, "\\").replace(/\\+/g, "\\");
      const match = path.match(/^([A-Za-z]:\\)/);
      if (match) {
        const drive = match[1];
        path = drive + path.slice(drive.length).replace(/[A-Za-z]:\\+/g, "");
      }
      return path.replace(/[*?"<>|]/g, "_");
    };

    // Generate disk ID
    const generateDiskId = (path: string): string => {
      const diskMatch = path.match(/^([A-Za-z]:)/);
      if (diskMatch) {
        return `202508A${diskMatch[1][0].toUpperCase().padStart(3, "0")}`;
      } else if (path.startsWith("\\")) {
        return "ROOT";
      } else {
        let hash = 0;
        for (let i = 0; i < path.length; i++) {
          hash = (hash << 5) - hash + path.charCodeAt(i);
          hash = hash & hash;
        }
        return "NETWORK_" + Math.abs(hash).toString(36).substring(0, 6);
      }
    };

    // Watch disk changes
    watch(selectedDiskId, () => {
      form.value.targetDiskId = selectedDiskId.value;
      validatePaths();
      if (selectedDisk.value) {
        loadCurrentDirectory();
      }
    });

    // Backup readiness
    const isBackupReady = computed(() => {
      return (
        isValidSourcePath.value &&
        isValidSourceDiskId.value &&
        isValidTargetDiskId.value
      );
    });

    // Message icon
    const messageIcon = computed(() => {
      switch (backendMessageType.value) {
        case "success":
          return "success-icon";
        case "error":
          return "error-icon";
        case "info":
          return "info-icon";
        default:
          return "info-icon";
      }
    });

    // Fetch disks
    const fetchDisks = async () => {
      try {
        disksLoaded.value = false;
        setMessage("正在获取磁盘列表...", "info");
        const diskList = await diskApi.scanDisks();
        disks.value = diskList || [];
        disksLoaded.value = true;
        setMessage(`已发现 ${disks.value.length} 个可用磁盘`, "success");
      } catch (err: any) {
        console.error("获取磁盘列表失败:", err);
        disks.value = [];
        disksLoaded.value = true;
        setMessage(`获取磁盘列表失败: ${err.message || "未知错误"}`, "error");
      }
    };

    // Validate paths
    const validatePaths = () => {
      isValidSourcePath.value =
        !!form.value.sourcePath && form.value.sourcePath.trim() !== "";
      isValidSourceDiskId.value = /^[A-Z0-9_]+$/.test(form.value.sourceDiskId);
      isValidTargetDiskId.value = /^[A-Z0-9_]+$/.test(form.value.targetDiskId);
    };

    // Switch view and load directory
    const setCurrentView = (type: "source" | "target") => {
      currentViewType.value = type;
      loadCurrentDirectory();
    };

    // Load current directory
    const loadCurrentDirectory = async () => {
      const currentPath =
        currentViewType.value === "source" ? form.value.sourcePath : null;

      if (!currentPath && currentViewType.value === "source") return;
      if (currentViewType.value === "target" && !selectedDiskId.value) return;

      try {
        setMessage(
          `正在加载${
            currentViewType.value === "source" ? "源" : "目标"
          }目录内容...`,
          "info"
        );
        const files =
          currentViewType.value === "source"
            ? await backupApi.getSourceFiles(currentPath!)
            : await backupApi.getSourceFiles(selectedDisk.value.mountPoint);
        const filteredFiles = files.map((file: any) => ({
          name: file.split("\\").pop() || file,
          path: normalizePath(file),
          isDirectory: true,
          size: 0,
          lastModified: Date.now(),
        }));
        rootNode.value = createFileNode(
          currentViewType.value === "source"
            ? currentPath!
            : selectedDisk.value.mountPoint,
          filteredFiles
        );
        setMessage(
          `${currentViewType.value === "source" ? "源" : "目标"}目录加载成功`,
          "success"
        );
      } catch (err: any) {
        setMessage(`加载失败: ${err.message || "未知错误"}`, "error");
      }
    };

    // Select source folder
    const selectSourceFolder = () => {
      const input = sourceFolderInput.value as HTMLInputElement;
      if (input) input.click();
    };

    const handleSourceFolderSelect = (e: Event) => {
      isLoadingFolder.value = true;

      const input = e.target as HTMLInputElement;
      if (input.files?.length) {
        try {
          const firstFile = input.files[0];
          const relativePath = firstFile.webkitRelativePath;
          if (!relativePath) {
            setMessage("请选择非根目录的文件夹", "warning");
            return;
          }

          const folderName = relativePath.split("/")[0];
          const fullPath = normalizePath(
            firstFile.path
              .replace(/\\/g, "/")
              .replace(`/${relativePath}`, `/${folderName}`)
          );

          form.value.sourcePath = fullPath;
          form.value.sourceDiskId = generateDiskId(fullPath);

          backupStore.updateSourcePath(fullPath);
          validatePaths();
          resetSelection();

          if (currentViewType.value === "source") {
            loadCurrentDirectory();
          }
          setMessage(
            `已选择源目录（磁盘: ${form.value.sourceDiskId}）: ${formatPath(
              fullPath
            )}`,
            "success"
          );
        } catch (err: any) {
          setMessage(`选择目录失败: ${err.message || "未知错误"}`, "error");
        } finally {
          input.value = "";
          isLoadingFolder.value = false;
        }
      } else {
        isLoadingFolder.value = false;
      }
    };

    // Handle disk change
    const onDiskChange = () => {
      if (selectedDisk.value) {
        loadCurrentDirectory();
      }
    };

    // Refresh
    const refresh = () => {
      try {
        fetchDisks();
        rootNode.value = null;
        resetSelection();
        form.value.sourcePath = "";
        form.value.sourceDiskId = "";
        form.value.targetDiskId = "";
        selectedDiskId.value = "";
        backupStore.updateSourcePath("");
        validatePaths();

        const input = sourceFolderInput.value as HTMLInputElement;
        if (input) input.value = "";
        setMessage("已清除所有选择", "success");
      } catch (err: any) {
        setMessage(`刷新失败: ${err.message || "未知错误"}`, "error");
      }
    };

    // Reset selection
    const resetSelection = () => {
      checkedKeys.value = [];
      selectedNode.value = null;
      progress.value = 0;
    };

    // Create file node
    const createFileNode = (parentPath: string, files: any[]) => {
      return {
        name: parentPath.split("\\").pop() || "",
        path: normalizePath(parentPath),
        isDirectory: true,
        children: files.map((file) => ({
          name: file.name,
          path: file.path,
          isDirectory: file.isDirectory,
          size: file.size || 0,
          lastModified: file.lastModified || Date.now(),
          children: [],
          childrenLoaded: false,
          isExpanded: false,
          isSensitive: !file.isDirectory && checkSensitive(file.name),
        })),
      };
    };

    // Check sensitive files
    const checkSensitive = (fileName: string) => {
      return sensitiveKeywords.value
        .split("|")
        .some((kw) => kw.trim() && fileName.includes(kw.trim()));
    };

    // Handle node check
    const handleNodeCheck = (node: any, checked: boolean) => {
      if (!node.isDirectory) {
        checkedKeys.value = [];
        setMessage("只能选择文件夹", "warning");
        return;
      }
      if (checked) {
        checkedKeys.value = [node.path];
        selectedNode.value = node;
        setMessage(`已选择: ${formatPath(node.path)}`, "info");
      } else {
        checkedKeys.value = [];
        selectedNode.value = null;
      }
    };

    // Load node children
    const loadNodeChildren = async (node: any) => {
      if (!node.isDirectory || node.childrenLoaded) return;

      try {
        node.loading = true;
        setMessage(`正在加载 ${node.name}...`, "info");
        const files = await backupApi.getSourceFiles(node.path);
        node.children = files.map((file: any) => ({
          name: file.split("\\").pop() || file,
          path: normalizePath(file),
          isDirectory: true,
          size: 0,
          lastModified: Date.now(),
          children: [],
          childrenLoaded: false,
          isExpanded: false,
          isSensitive: false,
        }));
        node.childrenLoaded = true;
        node.isExpanded = true;
        setMessage(`${node.name} 加载完成`, "success");
      } catch (err: any) {
        setMessage(`加载失败: ${err.message || "未知错误"}`, "error");
      } finally {
        node.loading = false;
      }
    };

    // Start backup
    const startBackup = async () => {
      if (!isBackupReady.value) {
        setMessage("请选择有效的源目录和目标磁盘", "error");
        return;
      }

      try {
        isBackingUp.value = true;
        setMessage("备份准备中...", "info");
        const backupSource = selectedNode.value?.path || form.value.sourcePath;

        const payload = {
          sourceDiskId: form.value.sourceDiskId,
          sourcePath: backupSource,
          targetDiskId: form.value.targetDiskId,
          backupMode: form.value.backupMode,
        };
        console.log("Sending backup request with payload:", payload);

        const { taskId } = await backupApi.createTask(payload);
        monitorBackupProgress(taskId);
      } catch (err: any) {
        isBackingUp.value = false;
        const errorMsg = err.message.includes("磁盘不存在")
          ? `备份失败: 目标磁盘 ${form.value.targetDiskId} 不存在或不可访问`
          : `备份失败: ${err.message || "未知错误"}`;
        setMessage(errorMsg, "error");
        console.error(
          "Backup error:",
          err.response?.data,
          err.response?.status
        );
      }
    };

    // Monitor backup progress
    const monitorBackupProgress = async (taskId: string) => {
      const interval = setInterval(async () => {
        try {
          const { progress: currentProgress } = await backupApi.getProgress(
            taskId
          );
          progress.value = currentProgress;
          if (currentProgress >= 100) {
            clearInterval(interval);
            isBackingUp.value = false;
            setMessage("备份完成", "success");
            fetchDisks();
          }
        } catch (err: any) {
          clearInterval(interval);
          isBackingUp.value = false;
          setMessage(`备份中断: ${err.message || "未知错误"}`, "error");
        }
      }, 1000);
    };

    // Sensitive keywords
    const fetchSensitiveKeywords = async () => {
      try {
        const config = await configApi.getConfig({
          keys: "sensitive_keywords",
        });
        sensitiveKeywords.value = config.sensitive_keywords || "";
      } catch (err: any) {
        setMessage(`获取敏感关键词失败: ${err.message || "未知错误"}`, "error");
      }
    };

    const saveSensitiveKeywords = async () => {
      try {
        await configApi.updateConfig({
          key: "sensitive_keywords",
          value: sensitiveKeywords.value,
        });
        setMessage("敏感关键词保存成功", "success");
      } catch (err: any) {
        setMessage(`保存失败: ${err.message || "未知错误"}`, "error");
      }
    };

    // Utility functions
    const setMessage = (
      msg: string,
      type: "success" | "error" | "info" | "warning" = "info"
    ) => {
      backupMessage.value = msg;
      backupMessageType.value = type;
      const timeout = type === "error" ? 5000 : 3000;
      setTimeout(() => {
        if (backupMessage.value === msg) backupMessage.value = "";
      }, timeout);
    };

    const formatPath = (path: string) => {
      if (!path) return "";
      const maxLength = 50;
      if (path.length <= maxLength) return path;
      const segments = path.split("\\");
      return segments.length <= 3
        ? path
        : `${segments[0]}\\...\\${segments.slice(-2).join("\\")}`;
    };

    const formatSize = (size?: number) => {
      if (size === undefined || size === null || size < 0) return "未知";
      if (size < 1024) return `${size} B`;
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
      if (size < 1024 * 1024 * 1024)
        return `${(size / (1024 * 1024)).toFixed(2)} MB`;
      return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };

    const formatTime = (timestamp?: number) => {
      return !timestamp ? "未知" : new Date(timestamp).toLocaleString();
    };

    const countDirectories = (node: any): number => {
      if (!node || !node.children) return 0;
      let count = node.isDirectory ? 1 : 0;
      node.children.forEach((child: any) => {
        count += countDirectories(child);
      });
      return count;
    };

    return {
      form,
      currentViewType,
      sensitiveKeywords,
      rootNode,
      selectedNode,
      isBackingUp,
      progress,
      backupMessage,
      backupMessageType,
      isBackupReady,
      messageIcon,
      checkedKeys,
      isLoadingFolder,
      disks,
      selectedDiskId,
      selectedDisk,
      disksLoaded,

      selectSourceFolder,
      handleSourceFolderSelect,
      onDiskChange,
      loadNodeChildren,
      handleNodeCheck,
      startBackup,
      refresh,
      saveSensitiveKeywords,
      formatPath,
      formatSize,
      formatTime,
      setMessage,
      setCurrentView,
      loadCurrentDirectory,
      countDirectories,
      fileTree,
      sourceFolderInput,
    };
  },
});
</script>
<style scoped>
/* 原有样式保持不变 */
.backup-manager {
  max-width: 1400px;
  margin: 0 auto;
  padding: 20px;
  background-color: #f8fafc;
  min-height: 100vh;
  box-sizing: border-box;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

h1 {
  color: #1e293b;
  font-size: 28px;
  margin: 0;
  font-weight: 600;
}

.system-status {
  display: flex;
  align-items: center;
  gap: 8px;
}

.status-indicator {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.status-indicator.online {
  background-color: #10b981;
}

.status-text {
  color: #64748b;
  font-size: 14px;
}

.control-card,
.content-card {
  background-color: #fff;
  border-radius: 12px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05),
    0 2px 4px -1px rgba(0, 0, 0, 0.03);
  padding: 20px;
  margin-bottom: 24px;
  transition: box-shadow 0.2s;
}

.control-card:hover,
.content-card:hover {
  box-shadow: 0 10px 15px -3px rgba(0, 0, 0, 0.08),
    0 4px 6px -2px rgba(0, 0, 0, 0.04);
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  margin-bottom: 24px;
  align-items: center;
}

.btn {
  padding: 10px 18px;
  border-radius: 6px;
  border: none;
  cursor: pointer;
  font-size: 14px;
  font-weight: 500;
  transition: all 0.2s;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.btn.primary {
  background-color: #3b82f6;
  color: white;
}

.btn.primary:hover {
  background-color: #2563eb;
}

.btn.secondary {
  background-color: #64748b;
  color: white;
}

.btn.secondary:hover {
  background-color: #475569;
}

.btn.accent {
  background-color: #10b981;
  color: white;
}

.btn.accent:hover {
  background-color: #059669;
}

.btn.default {
  background-color: #f1f5f9;
  color: #334155;
}

.btn.default:hover {
  background-color: #e2e8f0;
}

.btn.small {
  padding: 6px 12px;
  font-size: 13px;
}

.btn.disabled {
  opacity: 0.6;
  cursor: not-allowed;
}

.btn.disabled:hover {
  background-color: inherit;
}

.btn.loading .spinner {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}

.backup-mode-selector {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #334155;
  font-size: 14px;
}

.select-control {
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  background-color: white;
  color: #334155;
  font-size: 14px;
  min-width: 180px;
  transition: border-color 0.2s;
}

.select-control:disabled {
  background-color: #f1f5f9;
  cursor: not-allowed;
}

.select-control:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
}

.path-display-container {
  display: flex;
  flex-wrap: wrap;
  gap: 16px;
  margin-bottom: 24px;
}

.path-item {
  flex: 1;
  min-width: 300px;
  padding: 14px 16px;
  border-radius: 8px;
  border: 1px solid #e2e8f0;
  cursor: pointer;
  transition: all 0.2s;
}

.path-item.source-path {
  border-left: 4px solid #3b82f6;
}

.path-item.target-path {
  border-left: 4px solid #10b981;
}

.path-item.active {
  background-color: #f8fafc;
  border-color: #94a3b8;
  box-shadow: 0 1px 3px 0 rgba(0, 0, 0, 0.1);
}

.path-item:hover:not(.active) {
  border-color: #94a3b8;
}

.path-label {
  font-size: 13px;
  font-weight: 500;
  color: #64748b;
  margin-bottom: 4px;
  display: block;
}

.path-value {
  font-size: 14px;
  color: #1e293b;
  word-break: break-all;
  line-height: 1.4;
}

.sensitive-settings {
  display: flex;
  align-items: center;
  gap: 10px;
  padding-top: 12px;
  border-top: 1px solid #f1f5f9;
}

.sensitive-settings label {
  color: #334155;
  font-size: 14px;
  white-space: nowrap;
}

.keyword-input {
  flex: 1;
  min-width: 200px;
  padding: 10px 12px;
  border-radius: 6px;
  border: 1px solid #cbd5e1;
  font-size: 14px;
  transition: border-color 0.2s;
}

.keyword-input:focus {
  outline: none;
  border-color: #3b82f6;
  box-shadow: 0 0 0 2px rgba(59, 130, 246, 0.1);
}

.message-alert {
  padding: 14px 16px;
  border-radius: 8px;
  margin-bottom: 24px;
  display: flex;
  align-items: center;
  gap: 10px;
  animation: fadeIn 0.3s;
}

@keyframes fadeIn {
  from {
    opacity: 0;
    transform: translateY(-10px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

.message-alert.success {
  background-color: #f0fdf4;
  border: 1px solid #dcfce7;
}

.message-alert.error {
  background-color: #fef2f2;
  border: 1px solid #fee2e2;
}

.message-alert.info {
  background-color: #eff6ff;
  border: 1px solid #dbeafe;
}

.icon {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.success-icon {
  background-color: #10b981;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpolyline points='20 6 9 17 4 12'%3E%3C/polyline%3E%3C/svg%3E")
    no-repeat center;
}

.error-icon {
  background-color: #ef4444;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cline x1='18' y1='6' x2='6' y2='18'%3E%3C/line%3E%3Cline x1='6' y1='6' x2='18' y2='18'%3E%3C/line%3E%3C/svg%3E")
    no-repeat center;
}

.info-icon {
  background-color: #3b82f6;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'%3E%3C/circle%3E%3Cline x1='12' y1='16' x2='12' y2='12'%3E%3C/line%3E%3Cline x1='12' y1='8' x2='12.01' y2='8'%3E%3C/line%3E%3C/svg%3E")
    no-repeat center;
}

.message-text {
  flex: 1;
  color: #1e293b;
  font-size: 14px;
  line-height: 1.5;
}

.main-content {
  display: flex;
  gap: 24px;
  margin-bottom: 24px;
}

.content-card {
  flex: 1;
  display: flex;
  flex-direction: column;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16px;
  padding-bottom: 12px;
  border-bottom: 1px solid #f1f5f9;
}

.card-header h2 {
  font-size: 18px;
  color: #1e293b;
  margin: 0;
  font-weight: 600;
}

.view-stats {
  color: #64748b;
  font-size: 13px;
}

.card-body {
  flex: 1;
  overflow: hidden;
}

.tree-view {
  min-height: 500px;
}

.tree-container {
  max-height: calc(100% - 20px);
  overflow-y: auto;
  padding: 10px;
}

.tree-container ul {
  list-style: none;
  padding-left: 24px;
  margin: 4px 0;
}

.tree-container > ul {
  padding-left: 0;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 40px 20px;
  color: #94a3b8;
  text-align: center;
}

.empty-icon {
  width: 48px;
  height: 48px;
  margin-bottom: 16px;
  background-color: #e2e8f0;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z'%3E%3C/path%3E%3C/svg%3E")
    no-repeat center;
}

.empty-state p {
  margin: 0;
  font-size: 14px;
  line-height: 1.5;
}

.file-details {
  min-height: 500px;
}

.detail-item {
  padding: 12px 0;
  border-bottom: 1px solid #f1f5f9;
  display: flex;
  align-items: flex-start;
}

.detail-item:last-child {
  border-bottom: none;
}

.detail-label {
  width: 100px;
  flex-shrink: 0;
  font-weight: 500;
  color: #64748b;
  font-size: 14px;
}

.detail-value {
  flex: 1;
  color: #1e293b;
  font-size: 14px;
  word-break: break-all;
  line-height: 1.5;
}

.sensitive-indicator {
  padding: 12px 0;
  margin-top: 8px;
  display: flex;
  align-items: center;
  gap: 8px;
  background-color: #fef2f2;
  border-radius: 6px;
  padding: 10px 12px;
}

.warning-icon {
  width: 18px;
  height: 18px;
  background-color: #ef4444;
  mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Ccircle cx='12' cy='12' r='10'%3E%3C/circle%3E%3Cline x1='12' y1='8' x2='12' y2='12'%3E%3C/line%3E%3Cline x1='12' y1='16' x2='12.01' y2='16'%3E%3C/line%3E%3C/svg%3E")
    no-repeat center;
}

.indicator-text {
  color: #dc2626;
  font-size: 14px;
  font-weight: 500;
}

.progress-container {
  background-color: white;
  border-radius: 8px;
  padding: 16px;
  box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
}

.progress-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 12px;
}

.progress-label {
  font-size: 14px;
  font-weight: 500;
  color: #334155;
}

.progress-percentage {
  font-size: 14px;
  font-weight: 600;
  color: #3b82f6;
}

.progress-bar {
  height: 8px;
  background-color: #e2e8f0;
  border-radius: 4px;
  overflow: hidden;
  margin-bottom: 8px;
}

.progress-fill {
  height: 100%;
  background-color: #3b82f6;
  transition: width 0.3s ease;
}

.progress-fill.completed {
  background-color: #10b981;
}

.progress-status {
  font-size: 13px;
  color: #64748b;
}

/* 文件夹选择加载动画样式 */
.loading-overlay {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  background-color: rgba(255, 255, 255, 0.8);
  display: flex;
  justify-content: center;
  align-items: center;
  z-index: 1000;
  backdrop-filter: blur(2px);
  animation: fadeIn 0.3s ease-in-out;
}

.loading-spinner {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
}

.loading-spinner .spinner {
  width: 48px;
  height: 48px;
  border: 5px solid #f3f3f3;
  border-top: 5px solid #3b82f6;
  border-radius: 50%;
  animation: spin 1s linear infinite;
}

.loading-text {
  color: #334155;
  font-size: 16px;
  font-weight: 500;
}

/* 磁盘选择和路径输入样式 */
.disk-selector {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #334155;
  font-size: 14px;
  min-width: 280px;
}

.subpath-input:focus {
  outline: none;
  border-color: #3b82f6;
}

@media (max-width: 1024px) {
  .main-content {
    flex-direction: column;
  }

  .content-card {
    min-height: auto;
  }
}

@media (max-width: 768px) {
  .header {
    flex-direction: column;
    align-items: flex-start;
    gap: 12px;
  }

  .controls {
    flex-direction: column;
    align-items: stretch;
  }

  .backup-mode-selector,
  .disk-selector,
  .path-input {
    width: 100%;
  }

  .path-input-group {
    width: 100%;
  }

  .select-control {
    width: 100%;
    min-width: auto;
  }

  .path-item {
    min-width: 100%;
  }

  .sensitive-settings {
    flex-direction: column;
    align-items: stretch;
  }

  .card-header {
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .detail-item {
    flex-direction: column;
  }

  .detail-label {
    width: auto;
    margin-bottom: 4px;
  }

  .detail-value {
    width: 100%;
  }
}

.hidden {
  display: none !important;
}
</style>
