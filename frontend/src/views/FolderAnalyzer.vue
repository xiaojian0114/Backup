<template>
  <div class="file-system-analyzer">
    <h1>备份工具</h1>
    <div class="controls">
      <input
        type="file"
        id="folderInput"
        webkitdirectory
        directory
        @change="handleFolderSelect"
        style="display: none"
      />
      <button @click="selectFolder">选择源目录</button>

      <input
        type="file"
        id="backupFolderInput"
        webkitdirectory
        directory
        @change="handleBackupFolderSelect"
        style="display: none"
      />
      <button @click="selectBackupFolder">选择目标目录</button>

      <button
        @click="startBackup"
        :disabled="!isBackupReady || isBackingUp"
        :class="{ 'backing-up': isBackingUp }"
      >
        <span v-if="!isBackingUp">开始备份</span>
        <span v-if="isBackingUp">备份中...</span>
      </button>

      <button @click="refreshTree" :disabled="!selectedFolder">刷新</button>

      <div class="path-display source-path" v-if="selectedFolder">
        <span class="path-label">源目录:</span>
        <span class="path-value">{{ selectedFolder }}</span>
      </div>
      <div class="path-display target-path" v-if="backupTarget">
        <span class="path-label">目标目录:</span>
        <span class="path-value">{{ backupTarget }}</span>
      </div>

      <div class="sensitive-settings">
        <label>敏感关键词:</label>
        <input
          type="text"
          v-model="sensitiveKeywords"
          placeholder="使用 | 分隔多个关键词"
        />
        <button @click="saveSensitiveKeywords" class="save-btn">保存</button>
      </div>
    </div>

    <div v-if="backupMessage" class="backup-message" :class="backupMessageType">
      {{ backupMessage }}
    </div>

    <div class="main-content">
      <div class="tree-view">
        <h2>文件列表结构</h2>
        <div class="tree-container">
          <ul v-if="rootNode">
            <TreeNode
              :node="rootNode"
              :sensitive-keywords="sensitiveKeywords"
              @node-selected="selectNode"
              @node-expand-request="loadNodeChildren"
            />
          </ul>
          <div v-else class="empty-state">
            {{
              selectedFolder
                ? "加载目录失败，请点击刷新重试"
                : "请选择一个目录开始分析"
            }}
          </div>
        </div>
      </div>

      <div class="file-details" v-if="selectedNode">
        <h2>文件详情</h2>
        <div class="details-container">
          <div class="file-info">
            <div class="name">名称: {{ selectedNode.name }}</div>
            <div class="path">路径: {{ selectedNode.path }}</div>
            <div class="type">
              类型: {{ selectedNode.isDirectory ? "目录" : "文件" }}
            </div>
            <div v-if="!selectedNode.isDirectory">
              大小: {{ formatSize(selectedNode.size) }}
            </div>
            <div>修改时间: {{ formatTime(selectedNode.lastModified) }}</div>
            <div
              v-if="!selectedNode.isDirectory && selectedNode.isSensitive"
              class="sensitive-indicator"
            >
              <i class="fa fa-exclamation-triangle"></i> 敏感文件
            </div>
          </div>

          <div
            v-if="!selectedNode.isDirectory && selectedNode.contentPreview"
            class="file-preview"
          >
            <h3>内容预览</h3>
            <pre>{{ selectedNode.contentPreview }}</pre>
          </div>
        </div>
      </div>
    </div>

    <table class="stats-table" v-if="stats">
      <tbody>
        <tr>
          <td class="stat-label">总文件数:</td>
          <td class="stat-value">{{ stats.totalFiles }}</td>
          <td class="stat-label">总目录数:</td>
          <td class="stat-value">{{ stats.totalDirectories }}</td>
        </tr>
        <tr>
          <td class="stat-label">敏感文件数:</td>
          <td class="stat-value">{{ stats.sensitiveFiles }}</td>
          <td class="stat-label">总大小:</td>
          <td class="stat-value">{{ formatSize(stats.totalSize) }}</td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, computed, watch, onMounted } from "vue";
import TreeNode from "../components/TreeNode.vue";
import axios from "axios";
import { useBackupStore } from "@/store/backupStore";
import { configApi } from "@/api";
import { ElMessage } from "element-plus";

export default defineComponent({
  components: { TreeNode },
  setup() {
    const backupStore = useBackupStore();
    const selectedFolder = ref("");
    const backupTarget = ref("");
    const rootNode = ref<any>(null);
    const selectedNode = ref<any>(null);
    const stats = ref<any>(null);
    const isBackingUp = ref(false);
    const backupMessage = ref("");
    const backupMessageType = ref<"success" | "error" | "info">("info");
    const sensitiveKeywords = ref("");

    const isBackupReady = computed(
      () => !!selectedFolder.value && !!backupTarget.value
    );

    onMounted(() => {
      if (!selectedFolder.value) {
        backupStore.restoreState();
        selectedFolder.value = backupStore.sourcePath || "";
        backupTarget.value = backupStore.targetPath || "";
      }

      const savedKeywords = localStorage.getItem("sensitiveKeywords");
      if (savedKeywords) sensitiveKeywords.value = savedKeywords;
      else fetchSensitiveKeywords();

      if (selectedFolder.value) {
        analyzeFolder().catch((err) => {
          backupMessage.value = "上次目录可能已变更，请重新选择";
          backupMessageType.value = "info";
        });
      }
    });

    watch(sensitiveKeywords, (newVal) => {
      localStorage.setItem("sensitiveKeywords", newVal);
    });

    const fetchSensitiveKeywords = async () => {
      try {
        const res = await configApi.getConfig({ keys: "sensitive_keywords" });
        sensitiveKeywords.value = res.sensitive_keywords || "";
        localStorage.setItem("sensitiveKeywords", sensitiveKeywords.value);
      } catch (err) {
        ElMessage.error("获取敏感关键词失败");
      }
    };

    const saveSensitiveKeywords = async () => {
      if (!sensitiveKeywords.value.trim()) {
        ElMessage.warning("关键词不能为空");
        return;
      }
      try {
        await configApi.updateConfig({
          key: "sensitive_keywords",
          value: sensitiveKeywords.value,
        });
        localStorage.setItem("sensitiveKeywords", sensitiveKeywords.value);
        ElMessage.success("敏感关键词已更新");
      } catch (err) {
        ElMessage.error("保存失败");
      }
    };

    const selectFolder = () => {
      document.getElementById("folderInput")?.click();
    };

    const handleFolderSelect = async (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.files?.length && target.files[0].webkitRelativePath) {
        try {
          const firstFile = target.files[0];
          const fullPath = firstFile.path.replace(/\//g, "\\");
          const relativePath = firstFile.webkitRelativePath.replace(
            /\//g,
            "\\"
          );
          const parentPath = fullPath
            .replace(relativePath, "")
            .trim()
            .replace(/[\\/]$/, "");
          const folderSegments = relativePath.split("\\").slice(0, -1);
          const folderPath = folderSegments.length
            ? `${parentPath}\\${folderSegments.join("\\")}`.replace(
                /[\\/]+/g,
                "\\"
              )
            : parentPath;
          const formattedPath = folderPath.replace(/\\/g, "/");

          const res = await axios.post(
            "http://localhost:8080/api/select-file",
            {
              defaultPath: formattedPath,
            }
          );

          if (res.data.code === 200) {
            selectedFolder.value = formattedPath;
            backupStore.updateSourcePath(formattedPath);
            rootNode.value = createFileNode(formattedPath, res.data.data);
            backupMessage.value = `目录 "${folderSegments.join("/")}" 加载成功`;
            backupMessageType.value = "success";
          } else {
            backupMessage.value = res.data.msg || "目录加载失败";
            backupMessageType.value = "error";
          }
        } catch (err) {
          backupMessage.value = "选择目录失败，请重试";
          backupMessageType.value = "error";
        }
        target.value = "";
      }
    };

    const selectBackupFolder = () => {
      document.getElementById("backupFolderInput")?.click();
    };

    const handleBackupFolderSelect = async (event: Event) => {
      const target = event.target as HTMLInputElement;
      if (target.files?.length && target.files[0].webkitRelativePath) {
        try {
          const firstFile = target.files[0];
          const fullPath = firstFile.path.replace(/\//g, "\\");
          const relativePath = firstFile.webkitRelativePath.replace(
            /\//g,
            "\\"
          );
          const parentPath = fullPath
            .replace(relativePath, "")
            .trim()
            .replace(/[\\/]$/, "");
          const folderSegments = relativePath.split("\\").slice(0, -1);
          const folderPath = folderSegments.length
            ? `${parentPath}\\${folderSegments.join("\\")}`.replace(
                /[\\/]+/g,
                "\\"
              )
            : parentPath;
          const formattedPath = folderPath.replace(/\\/g, "/");

          const res = await axios.post(
            "http://localhost:8080/api/select-file",
            {
              defaultPath: formattedPath,
            }
          );

          if (res.data.code === 200) {
            backupTarget.value = formattedPath;
            backupStore.updateTargetPath(formattedPath);
            backupMessage.value = `目标目录设置成功`;
            backupMessageType.value = "success";
          } else {
            backupMessage.value = res.data.msg || "目标目录无效";
            backupMessageType.value = "error";
          }
        } catch (err) {
          backupMessage.value = "选择目标目录失败，请重试";
          backupMessageType.value = "error";
        }
        target.value = "";
      }
    };

    const createFileNode = (parentPath: string, fileList: any[]) => {
      return {
        name: parentPath.split("/").pop() || "",
        path: parentPath,
        isDirectory: true,
        children: fileList.map((file: any) => ({
          name: file.name,
          path: file.path.replace(/\\/g, "/"),
          isDirectory: file.isDirectory,
          size: file.size,
          lastModified: file.lastModified,
          children: [],
          childrenLoaded: false,
          isExpanded: false,
          isSensitive: !file.isDirectory && checkSensitive(file.name),
        })),
      };
    };

    const checkSensitive = (fileName: string) => {
      return sensitiveKeywords.value
        .split("|")
        .some((kw) => kw.trim() && fileName.includes(kw.trim()));
    };

    const analyzeFolder = async () => {
      if (!selectedFolder.value) return Promise.reject("无路径");

      try {
        const res = await axios.post("http://localhost:8080/api/select-file", {
          defaultPath: selectedFolder.value,
        });

        if (res.data.code === 200) {
          rootNode.value = createFileNode(selectedFolder.value, res.data.data);
          return Promise.resolve();
        } else {
          return Promise.reject(res.data.msg || "加载失败");
        }
      } catch (err) {
        return Promise.reject(err);
      }
    };

    const loadNodeChildren = async (node: any) => {
      if (!node.isDirectory || node.childrenLoaded) return;

      try {
        node.loading = true;
        backupMessage.value = `正在加载 ${node.name} 的内容...`;
        backupMessageType.value = "info";

        const res = await axios.post("http://localhost:8080/api/select-file", {
          defaultPath: node.path,
        });

        if (res.data.code === 200) {
          node.children = res.data.data.map((file: any) => ({
            name: file.name,
            path: file.path.replace(/\\/g, "/"),
            isDirectory: file.isDirectory,
            size: file.size,
            lastModified: file.lastModified,
            children: [],
            childrenLoaded: false,
            isExpanded: false,
            isSensitive: !file.isDirectory && checkSensitive(file.name),
          }));

          node.childrenLoaded = true;
          node.isExpanded = true;
          node.loading = false;
          backupMessage.value = `${node.name} 加载完成`;
          backupMessageType.value = "success";
        } else {
          node.loading = false;
          backupMessage.value = `加载失败: ${res.data.msg}`;
          backupMessageType.value = "error";
        }
      } catch (err) {
        node.loading = false;
        backupMessage.value = `加载 ${node.name} 失败，请重试`;
        backupMessageType.value = "error";
      }
    };

    const refreshTree = async () => {
      if (!selectedFolder.value) {
        backupMessage.value = "请先选择源目录";
        backupMessageType.value = "info";
        return;
      }

      try {
        backupMessage.value = "刷新中...";
        backupMessageType.value = "info";
        rootNode.value = null;
        await analyzeFolder();
        backupMessage.value = "目录已刷新";
        backupMessageType.value = "success";
      } catch (err) {
        backupMessage.value = "刷新失败: " + (err as Error).message;
        backupMessageType.value = "error";
      }
    };

    const selectNode = (node: any) => {
      selectedNode.value = node;
    };

    const startBackup = async () => {
      if (!selectedFolder.value || !backupTarget.value) {
        backupMessage.value = "请选择源目录和目标目录";
        backupMessageType.value = "error";
        return;
      }
      if (selectedFolder.value === backupTarget.value) {
        backupMessage.value = "源目录和目标目录不能相同";
        backupMessageType.value = "error";
        return;
      }

      try {
        isBackingUp.value = true;
        backupMessage.value = "备份中...";
        backupMessageType.value = "info";

        const res = await axios.post("http://localhost:8080/api/backup", {
          sourcePath: selectedFolder.value,
          targetPath: backupTarget.value,
          backupMode: "COPY",
        });

        if (res.data.code === 200) {
          backupMessage.value = "备份成功";
          backupMessageType.value = "success";
          stats.value = res.data.stats || null;
        } else {
          backupMessage.value = res.data.msg || "备份失败";
          backupMessageType.value = "error";
        }
      } catch (err) {
        backupMessage.value = "备份失败: 网络错误";
        backupMessageType.value = "error";
      } finally {
        isBackingUp.value = false;
      }
    };

    const formatSize = (size?: number) => {
      if (size === undefined || size < 0) return "未知";
      if (size < 1024) return `${size} B`;
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(2)} KB`;
      if (size < 1024 * 1024 * 1024)
        return `${(size / (1024 * 1024)).toFixed(2)} MB`;
      return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
    };

    const formatTime = (timestamp?: number) => {
      if (!timestamp || timestamp <= 0) return "未知";
      return new Date(timestamp).toLocaleString();
    };

    return {
      selectedFolder,
      backupTarget,
      sensitiveKeywords,
      rootNode,
      selectedNode,
      stats,
      isBackingUp,
      backupMessage,
      backupMessageType,
      isBackupReady,
      selectFolder,
      handleFolderSelect,
      selectBackupFolder,
      handleBackupFolderSelect,
      analyzeFolder,
      selectNode,
      loadNodeChildren,
      refreshTree,
      startBackup,
      formatSize,
      formatTime,
      fetchSensitiveKeywords,
      saveSensitiveKeywords,
    };
  },
});
</script>

<style scoped>
.tree-container {
  max-height: 500px;
  overflow-y: auto;
  padding: 10px;
}

.tree-container > ul {
  padding-left: 0;
  margin: 0;
}

.tree-container ul {
  list-style: none;
  padding-left: 24px;
  margin: 4px 0;
}

.tree-node {
  margin: 2px 0;
  position: relative;
}

.node-content {
  display: flex;
  align-items: center;
  padding: 4px 6px;
  border-radius: 3px;
  cursor: pointer;
}

.node-content:hover {
  background-color: #f0f7ff;
}

.expand-icon {
  width: 16px;
  height: 16px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  margin-right: 6px;
  font-size: 12px;
  color: #666;
}

.dir-name {
  color: #1890ff;
  font-weight: 500;
}

.file-name {
  color: #333;
}

.sensitive-badge {
  margin-left: 8px;
  padding: 1px 6px;
  background: #fff1f0;
  color: #f5222d;
  font-size: 12px;
  border-radius: 2px;
}

.tree-node::before {
  content: "";
  position: absolute;
  left: -16px;
  top: 0;
  bottom: 0;
  width: 1px;
  background-color: #e8e8e8;
}

.tree-node:last-child::before {
  height: 16px;
}

.tree-node::after {
  content: "";
  position: absolute;
  left: -16px;
  top: 12px;
  width: 16px;
  height: 1px;
  background-color: #e8e8e8;
}

.file-system-analyzer {
  max-width: 1200px;
  margin: 0 auto;
  padding: 20px;
}

.controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 20px;
  align-items: center;
}

button {
  padding: 8px 16px;
  cursor: pointer;
  background: #42b983;
  color: white;
  border: none;
  border-radius: 4px;
}

button:disabled {
  background: #ccc;
  cursor: not-allowed;
}

button.backing-up {
  background: #f5a623;
}

.path-display {
  margin: 5px 10px;
  padding: 8px 12px;
  border-radius: 4px;
  font-size: 14px;
  word-wrap: break-word;
  max-width: 300px;
  flex-shrink: 1;
}

.source-path {
  background-color: #e6f4ff;
  border: 1px solid #91d5ff;
}

.target-path {
  background-color: #f6ffed;
  border: 1px solid #b7eb8f;
}

.path-label {
  font-weight: bold;
  margin-right: 6px;
}

.source-path .path-value {
  color: #1890ff;
}

.target-path .path-value {
  color: #52c41a;
}

.sensitive-settings {
  margin-left: auto;
  display: flex;
  align-items: center;
  gap: 8px;
  margin-top: 5px;
}

.sensitive-settings input {
  padding: 6px;
  border: 1px solid #ddd;
  border-radius: 4px;
}

.save-btn {
  background: #1890ff;
  padding: 6px 12px;
}

.backup-message {
  padding: 10px;
  margin-bottom: 20px;
  border-radius: 4px;
}

.backup-message.success {
  background: #e6f7ed;
  color: #1890ff;
}

.backup-message.error {
  background: #fde2e2;
  color: #f5222d;
}

.backup-message.info {
  background: #e6f7ff;
  color: #1890ff;
}

.main-content {
  display: flex;
  gap: 20px;
}

.tree-view {
  flex: 1;
  border: 1px solid #eee;
  border-radius: 4px;
  padding: 10px;
}

.file-details {
  flex: 1;
  border: 1px solid #eee;
  border-radius: 4px;
  padding: 10px;
}

.details-container {
  max-height: 500px;
  overflow-y: auto;
}

.file-info > div {
  margin: 8px 0;
}

.sensitive-indicator {
  color: #f5222d;
  margin-top: 10px;
}

.file-preview pre {
  background: #f5f5f5;
  padding: 10px;
  border-radius: 4px;
  max-height: 300px;
  overflow-y: auto;
}

.stats-table {
  width: 100%;
  margin-top: 20px;
  border-collapse: collapse;
}

.stats-table td {
  border: 1px solid #eee;
  padding: 8px 12px;
}

.stat-label {
  font-weight: bold;
  background: #f5f5f5;
}

.empty-state {
  color: #666;
  padding: 20px;
  text-align: center;
  border: 1px dashed #ddd;
  border-radius: 4px;
  margin: 10px;
}

@media (max-width: 768px) {
  .main-content {
    flex-direction: column;
  }

  .path-display {
    max-width: 100%;
    width: 100%;
    margin: 5px 0;
  }

  .sensitive-settings {
    margin-left: 0;
    width: 100%;
    margin-top: 10px;
  }
}
</style>
