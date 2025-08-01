<template>
  <div class="backup-manager">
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

        <!-- 目标目录选择 -->
        <input
          type="file"
          id="targetFolderInput"
          ref="targetFolderInput"
          webkitdirectory
          directory
          @change="handleTargetFolderSelect"
          class="hidden"
        />
        <button @click="selectTargetFolder" class="btn secondary">
          选择目标目录
        </button>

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
          :disabled="!form.sourcePath && !form.targetPath"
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
          v-if="form.targetPath"
          @click="setCurrentView('target')"
          :class="{ active: currentViewType === 'target' }"
        >
          <div class="path-label">目标目录</div>
          <div class="path-value">{{ formatPath(form.targetPath) }}</div>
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
                  (currentViewType === "target" && form.targetPath)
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
import { defineComponent, ref, computed, onMounted } from "vue";
import TreeNode from "../components/TreeNode.vue";
import { useBackupStore } from "@/store/backupStore";
import { backupApi, configApi } from "@/api";
import { ElMessage } from "element-plus";

export default defineComponent({
  components: { TreeNode },
  setup() {
    const backupStore = useBackupStore();

    // 表单状态
    const form = ref({
      sourceDiskId: "", // 源磁盘ID（格式：C、D，无冒号）
      sourcePath: "", // 源路径
      targetDiskId: "", // 目标磁盘ID（格式：C、D，无冒号）
      targetPath: "", // 目标路径
      backupMode: "COPY" as "COPY" | "MOVE",
    });

    // 当前视图类型
    const currentViewType = ref<"source" | "target">("source");

    // 其他状态
    const sensitiveKeywords = ref("");
    const rootNode = ref<any>(null);
    const selectedNode = ref<any>(null);
    const isBackingUp = ref(false);
    const progress = ref(0);
    const backupMessage = ref("");
    const backupMessageType = ref<"success" | "error" | "info">("info");
    const checkedKeys = ref<string[]>([]); // 存储选中的节点路径

    // 引用
    const fileTree = ref(null);
    const sourceFolderInput = ref(null);
    const targetFolderInput = ref(null);

    // 路径验证状态
    const isValidSourcePath = ref(false);
    const isValidTargetPath = ref(false);
    const isValidSourceDiskId = ref(false);
    const isValidTargetDiskId = ref(false);

    onMounted(() => {
      form.value.sourcePath = backupStore.sourcePath || "";
      form.value.targetPath = backupStore.targetPath || "";
      validatePaths();
      fetchSensitiveKeywords();
      if (form.value.sourcePath) loadCurrentDirectory();
    });

    // 备份就绪状态
    const isBackupReady = computed(() => {
      return (
        isValidSourcePath.value &&
        isValidTargetPath.value &&
        isValidSourceDiskId.value &&
        isValidTargetDiskId.value
      );
    });

    // 消息图标
    const messageIcon = computed(() => {
      switch (backupMessageType.value) {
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

    // 路径验证
    const validatePaths = () => {
      isValidSourcePath.value =
        !!form.value.sourcePath && form.value.sourcePath.trim() !== "";
      isValidTargetPath.value =
        !!form.value.targetPath && form.value.targetPath.trim() !== "";
      isValidSourceDiskId.value = /^[A-Z0-9_]+$/.test(form.value.sourceDiskId);
      isValidTargetDiskId.value = /^[A-Z0-9_]+$/.test(form.value.targetDiskId);
    };

    // 切换视图并加载目录
    const setCurrentView = (type: "source" | "target") => {
      currentViewType.value = type;
      loadCurrentDirectory();
    };

    // 加载当前视图的目录
    const loadCurrentDirectory = () => {
      const currentPath =
        currentViewType.value === "source"
          ? form.value.sourcePath
          : form.value.targetPath;

      if (!currentPath) return;

      try {
        setMessage(
          `正在加载${
            currentViewType.value === "source" ? "源" : "目标"
          }目录内容...`,
          "info"
        );
        backupApi
          .getSourceFiles(currentPath)
          .then((files) => {
            const filteredFiles = files.filter((file: any) => file.isDirectory);
            rootNode.value = createFileNode(currentPath, filteredFiles);
            setMessage(
              `${
                currentViewType.value === "source" ? "源" : "目标"
              }目录加载成功`,
              "success"
            );
          })
          .catch((err) => {
            setMessage(`加载失败: ${(err as Error).message}`, "error");
          });
      } catch (err) {
        setMessage(`加载失败: ${(err as Error).message}`, "error");
      }
    };

    // 选择源目录
    const selectSourceFolder = () => {
      (sourceFolderInput.value as HTMLInputElement).click();
    };

    const handleSourceFolderSelect = (e: Event) => {
      const input = e.target as HTMLInputElement;
      if (input.files?.length) {
        try {
          const firstFile = input.files[0];
          const relativePath = firstFile.webkitRelativePath;
          if (!relativePath) {
            setMessage("请选择非根目录的文件夹", "warning");
            return;
          }

          // 处理路径格式
          const folderName = relativePath.split("/")[0];
          const fullPath = firstFile.path
            .replace(/\\/g, "/")
            .replace(`/${relativePath}`, `/${folderName}`);

          form.value.sourcePath = fullPath;

          // 提取磁盘ID
          const diskMatch = fullPath.match(/^([A-Za-z]):/);
          if (diskMatch) {
            form.value.sourceDiskId = diskMatch[1].toUpperCase(); // 转为大写（如c→C）
          } else if (fullPath.startsWith("/")) {
            // 处理类Unix系统路径
            form.value.sourceDiskId = "ROOT";
          } else {
            // 网络路径或特殊磁盘
            form.value.sourceDiskId =
              "NETWORK_" + btoa(fullPath).substring(0, 6);
          }

          // 检查磁盘有效性
          if (!checkDiskExists(form.value.sourceDiskId)) {
            setMessage(
              `源磁盘 ${form.value.sourceDiskId} 不存在或不可访问`,
              "error"
            );
            return;
          }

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
        } catch (err) {
          setMessage("选择目录失败: " + (err as Error).message, "error");
        } finally {
          input.value = null;
        }
      }
    };

    // 选择目标目录
    const selectTargetFolder = () => {
      (targetFolderInput.value as HTMLInputElement).click();
    };

    const handleTargetFolderSelect = (e: Event) => {
      const input = e.target as HTMLInputElement;
      if (input.files?.length) {
        try {
          const firstFile = input.files[0];
          const relativePath = firstFile.webkitRelativePath;
          if (!relativePath) {
            setMessage("请选择非根目录的文件夹", "warning");
            return;
          }

          // 处理路径格式
          const folderName = relativePath.split("/")[0];
          const fullPath = firstFile.path
            .replace(/\\/g, "/")
            .replace(`/${relativePath}`, `/${folderName}`);

          form.value.targetPath = fullPath;

          // 提取磁盘ID
          const diskMatch = fullPath.match(/^([A-Za-z]):/);
          if (diskMatch) {
            form.value.targetDiskId = diskMatch[1].toUpperCase(); // 转为大写
          } else if (fullPath.startsWith("/")) {
            // 处理类Unix系统路径
            form.value.targetDiskId = "ROOT";
          } else {
            // 网络路径或特殊磁盘
            form.value.targetDiskId =
              "NETWORK_" + btoa(fullPath).substring(0, 6);
          }

          // 检查磁盘有效性
          if (!checkDiskExists(form.value.targetDiskId)) {
            setMessage(
              `目标磁盘 ${form.value.targetDiskId} 不存在或不可访问`,
              "error"
            );
            return;
          }

          backupStore.updateTargetPath(fullPath);
          validatePaths();

          if (currentViewType.value === "target") {
            loadCurrentDirectory();
          }
          setMessage(
            `已选择目标目录（磁盘: ${form.value.targetDiskId}）: ${formatPath(
              fullPath
            )}`,
            "success"
          );
        } catch (err) {
          setMessage("选择目标目录失败: " + (err as Error).message, "error");
        } finally {
          input.value = null;
        }
      }
    };

    // 刷新功能
    const refresh = () => {
      try {
        rootNode.value = null;
        resetSelection();
        form.value.sourcePath = "";
        form.value.targetPath = "";
        form.value.sourceDiskId = "";
        form.value.targetDiskId = "";
        backupStore.updateSourcePath("");
        backupStore.updateTargetPath("");
        validatePaths();
        (sourceFolderInput.value as HTMLInputElement).value = null;
        (targetFolderInput.value as HTMLInputElement).value = null;
        setMessage("已清除所有选择", "success");
      } catch (err) {
        setMessage("刷新失败: " + (err as Error).message, "error");
      }
    };

    // 重置选择状态
    const resetSelection = () => {
      checkedKeys.value = []; // 重置选中状态
      selectedNode.value = null;
      progress.value = 0;
    };

    // 创建文件节点（支持多层展开）
    const createFileNode = (parentPath: string, files: any[]) => {
      return {
        name: parentPath.split("/").pop() || "",
        path: parentPath,
        isDirectory: true,
        children: files.map((file) => ({
          name: file.name,
          path: file.path.replace(/\\/g, "/"),
          isDirectory: file.isDirectory,
          size: file.size,
          lastModified: file.lastModified,
          children: [], // 子节点初始为空
          childrenLoaded: false, // 是否加载过子节点
          isExpanded: false, // 是否展开
          isSensitive: !file.isDirectory && checkSensitive(file.name),
        })),
      };
    };

    // 检查敏感文件
    const checkSensitive = (fileName: string) => {
      return sensitiveKeywords.value
        .split("|")
        .some((kw) => kw.trim() && fileName.includes(kw.trim()));
    };

    // 处理节点选择
    const handleNodeCheck = (node: any, checked: boolean) => {
      if (!node.isDirectory) {
        checkedKeys.value = []; // 清空选中状态
        setMessage("只能选择文件夹", "warning");
        return;
      }
      if (checked) {
        checkedKeys.value = [node.path]; // 设置选中状态
        selectedNode.value = node;
        setMessage(`已选择: ${formatPath(node.path)}`, "info");
      } else {
        checkedKeys.value = []; // 清空选中状态
        selectedNode.value = null;
      }
    };

    // 加载节点子目录（支持多层展开）
    const loadNodeChildren = async (node: any) => {
      if (!node.isDirectory || node.childrenLoaded) return;

      try {
        node.loading = true;
        setMessage(`正在加载 ${node.name}...`, "info");
        const files = await backupApi.getSourceFiles(node.path);
        node.children = files.map((file: any) => ({
          name: file.name,
          path: file.path.replace(/\\/g, "/"),
          isDirectory: file.isDirectory,
          size: file.size,
          lastModified: file.lastModified,
          children: [],
          childrenLoaded: false,
          isExpanded: false, // 初始不展开，需手动点击
          isSensitive: !file.isDirectory && checkSensitive(file.name),
        }));
        node.childrenLoaded = true;
        node.isExpanded = true; // 加载后自动展开当前目录
        setMessage(`${node.name} 加载完成`, "success");
      } catch (err) {
        setMessage(`加载失败: ${(err as Error).message}`, "error");
      } finally {
        node.loading = false;
      }
    };

    // 开始备份
    const startBackup = async () => {
      if (!isBackupReady.value) {
        setMessage("请选择有效的源目录和目标目录", "error");
        return;
      }
      if (form.value.sourcePath === form.value.targetPath) {
        setMessage("源目录和目标目录不能相同", "error");
        return;
      }

      try {
        isBackingUp.value = true;
        setMessage("备份准备中...", "info");
        const backupSource = selectedNode.value?.path || form.value.sourcePath;

        console.log("开始备份，参数:", {
          sourceDiskId: form.value.sourceDiskId,
          sourcePath: backupSource,
          targetDiskId: form.value.targetDiskId,
          targetPath: form.value.targetPath,
          backupMode: form.value.backupMode,
        });

        const { taskId } = await backupApi.createTask({
          sourceDiskId: form.value.sourceDiskId,
          sourcePath: backupSource,
          targetDiskId: form.value.targetDiskId,
          targetPath: form.value.targetPath,
          backupMode: form.value.backupMode,
        });
        monitorBackupProgress(taskId);
      } catch (err) {
        isBackingUp.value = false;
        // 优化错误提示：明确磁盘ID问题
        const errorMsg = (err as Error).message.includes("磁盘不存在")
          ? `备份失败: 目标磁盘 ${form.value.targetDiskId} 不存在或不可访问，请检查路径`
          : `备份失败: ${(err as Error).message}`;
        setMessage(errorMsg, "error");
      }
    };

    // 监控备份进度
    const monitorBackupProgress = (taskId: string) => {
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
          }
        } catch (err) {
          clearInterval(interval);
          isBackingUp.value = false;
          setMessage("备份中断", "error");
        }
      }, 1000);
    };

    // 敏感关键词相关
    const fetchSensitiveKeywords = async () => {
      try {
        const config = await configApi.getConfig({
          keys: "sensitive_keywords",
        });
        sensitiveKeywords.value = config.sensitive_keywords || "";
      } catch (err) {
        setMessage("获取敏感关键词失败", "error");
      }
    };

    const saveSensitiveKeywords = async () => {
      try {
        await configApi.updateConfig({
          key: "sensitive_keywords",
          value: sensitiveKeywords.value,
        });
        setMessage("敏感关键词保存成功", "success");
      } catch (err) {
        setMessage("保存失败", "error");
      }
    };

    // 辅助函数：检查磁盘是否存在（前端模拟，实际需后端配合）
    const checkDiskExists = (diskId: string) => {
      // 注意：前端无法直接访问系统磁盘信息，此函数仅为示例
      // 实际项目中应调用后端API验证磁盘存在性

      // 模拟验证逻辑：
      if (diskId === "ROOT") return true; // 类Unix根目录
      if (diskId.startsWith("NETWORK_")) return true; // 网络路径

      // Windows盘符验证（示例）
      if (/^[A-Z]$/.test(diskId)) {
        // 此处应调用后端API检查
        console.log(`模拟检查磁盘 ${diskId} 是否存在...`);
        return true; // 假设所有A-Z盘符都可能存在
      }

      return false;
    };

    // 工具函数
    const setMessage = (
      msg: string,
      type: "success" | "error" | "info" = "info"
    ) => {
      backupMessage.value = msg;
      backupMessageType.value = type;
      const timeout = type === "error" ? 5000 : 3000;
      setTimeout(() => {
        if (backupMessage.value === msg) backupMessage.value = "";
      }, timeout);
    };

    const formatPath = (path: string) => {
      const maxLength = 50;
      if (path.length <= maxLength) return path;
      const segments = path.split("/");
      return segments.length <= 3
        ? path
        : `${segments[0]}/.../${segments.slice(-2).join("/")}`;
    };

    const formatSize = (size?: number) => {
      if (!size || size < 0) return "未知";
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
        count += countDirectories(child); // 递归统计所有层级目录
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
      selectSourceFolder,
      handleSourceFolderSelect,
      selectTargetFolder,
      handleTargetFolderSelect,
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
      targetFolderInput,
    };
  },
});
</script>

<style scoped>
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

  .backup-mode-selector {
    width: 100%;
    justify-content: space-between;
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
