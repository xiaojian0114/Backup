<template>
  <div class="disk-management">
    <h2>硬盘管理</h2>
    <div class="button-group">
      <el-button type="primary" @click="scanDisks">
        <el-icon><Refresh /></el-icon>扫描物理磁盘
      </el-button>
      <el-button @click="checkDisks">
        <el-icon><Check /></el-icon>检查硬盘状态
      </el-button>
      <el-button @click="initializeDisk">
        <el-icon><Plus /></el-icon>手动初始化硬盘
      </el-button>
      <el-button type="success" @click="openRemoteDiskDialog">
        <el-icon><Link /></el-icon>添加远程硬盘
      </el-button>
    </div>

    <el-table
      :data="disks"
      style="width: 100%"
      stripe
      border
      :empty-text="loading ? '加载中...' : '暂无硬盘信息，请点击扫描'"
    >
      <el-table-column
        prop="diskId"
        label="硬盘ID"
        width="160"
      ></el-table-column>
      <el-table-column
        prop="serialNumber"
        label="序列号"
        width="180"
      ></el-table-column>
      <el-table-column
        prop="totalCapacity"
        label="总容量(GB)"
        width="120"
        :formatter="formatCapacity"
      ></el-table-column>
      <el-table-column
        prop="availableCapacity"
        label="可用容量(GB)"
        width="120"
        :formatter="formatCapacity"
      ></el-table-column>
      <el-table-column
        prop="mountPoint"
        label="挂载点"
        min-width="180"
      ></el-table-column>
      <el-table-column
        prop="status"
        label="状态"
        width="100"
        :formatter="formatStatus"
      ></el-table-column>
      <el-table-column label="操作" width="120">
        <template v-slot="{ row }">
          <el-button
            type="primary"
            size="small"
            @click="migrateDisk(row)"
            :disabled="row.status !== 'ACTIVE'"
          >
            <el-icon><ArrowRight /></el-icon>迁移
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <el-dialog
      title="添加远程硬盘（SMB）"
      v-model="remoteDialogVisible"
      width="500px"
    >
      <el-form
        ref="remoteFormRef"
        :model="remoteForm"
        :rules="remoteRules"
        label-width="120px"
      >
        <el-form-item label="SMB地址" prop="smbUrl">
          <el-input
            v-model="remoteForm.smbUrl"
            placeholder="格式：smb://IP地址/共享目录（例：smb://121.4.51.19/backup）"
          ></el-input>
        </el-form-item>
        <el-form-item label="登录用户名" prop="username">
          <el-input
            v-model="remoteForm.username"
            placeholder="SMB服务器登录用户名"
          ></el-input>
        </el-form-item>
        <el-form-item label="登录密码" prop="password">
          <el-input
            v-model="remoteForm.password"
            type="password"
            placeholder="SMB服务器登录密码"
          ></el-input>
        </el-form-item>
        <el-form-item label="硬盘序列号" prop="serialNumber">
          <el-input
            v-model="remoteForm.serialNumber"
            placeholder="自定义序列号（例：SMB-121.4.51.19）"
          ></el-input>
        </el-form-item>
        <el-form-item label="连接超时(秒)" prop="timeout">
          <el-input-number
            v-model="remoteForm.timeout"
            :min="5"
            :max="60"
            :step="1"
            placeholder="默认10秒"
          ></el-input-number>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="remoteDialogVisible = false">取消</el-button>
        <el-button type="primary" @click="submitRemoteDisk">确认添加</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref, onMounted } from "vue";
import { diskApi } from "@/api";
import { DiskInfo, MigrateDiskParams, RemoteDiskParams } from "@/api/types";
import {
  ElMessage,
  ElLoading,
  ElMessageBox,
  ElForm,
  ElFormItem,
  ElInput,
  ElInputNumber,
} from "element-plus";
import {
  Refresh,
  Check,
  Plus,
  ArrowRight,
  Link,
} from "@element-plus/icons-vue";

export default defineComponent({
  components: {
    Refresh,
    Check,
    Plus,
    ArrowRight,
    Link,
    ElForm,
    ElFormItem,
    ElInput,
    ElInputNumber,
  },
  setup() {
    const disks = ref<DiskInfo[]>([]);
    const loading = ref(false);

    const remoteDialogVisible = ref(false);
    const remoteFormRef = ref<any>(null);
    const remoteForm = ref<RemoteDiskParams>({
      smbUrl: "",
      username: "",
      password: "",
      serialNumber: "",
      timeout: 10,
    });
    const remoteRules = ref({
      smbUrl: [
        { required: true, message: "请输入SMB地址", trigger: "blur" },
        {
          pattern: /^smb:\/\/.*?\/.+/,
          message: "格式错误，需以smb://开头并包含共享目录",
          trigger: "blur",
        },
      ],
      username: [
        { required: true, message: "请输入登录用户名", trigger: "blur" },
      ],
      password: [
        { required: true, message: "请输入登录密码", trigger: "blur" },
      ],
      serialNumber: [
        { required: true, message: "请输入硬盘序列号", trigger: "blur" },
      ],
      timeout: [
        { required: true, message: "请输入超时时间", trigger: "blur" },
        { type: "number", min: 5, message: "超时时间不能少于5秒" },
      ],
    });

    const formatCapacity = (row: any, column: any, value: number) => {
      return value ? (value / 1024 / 1024 / 1024).toFixed(2) : "0.00";
    };

    const formatStatus = (row: any, column: any, value: string) => {
      const statusMap: Record<string, string> = {
        ACTIVE: "活跃",
        PENDING: "待迁移",
        ARCHIVED: "已归档",
        ERROR: "错误",
        REMOTE: "远程连接",
      };
      return statusMap[value] || value;
    };

    const loadDisks = async () => {
      loading.value = true;
      try {
        const diskList = await diskApi.getDisks();
        disks.value = diskList;
      } catch (error: any) {
        ElMessage.error(error.msg || "加载磁盘列表失败");
      } finally {
        loading.value = false;
      }
    };

    const scanDisks = async () => {
      const loadingInstance = ElLoading.service({
        lock: true,
        text: "正在扫描物理磁盘...",
        background: "rgba(0, 0, 0, 0.1)",
      });
      try {
        const scannedDisks = await diskApi.scanDisks();
        disks.value = scannedDisks;
        ElMessage.success(`扫描完成，共发现 ${scannedDisks.length} 个磁盘`);
      } catch (error: any) {
        ElMessage.error(error.msg || "扫描失败，请检查权限");
      } finally {
        loadingInstance.close();
      }
    };

    const checkDisks = async () => {
      try {
        await diskApi.checkStatus();
        ElMessage.success("硬盘状态检查完成");
        loadDisks();
      } catch (error: any) {
        ElMessage.error(error.msg || "检查失败");
      }
    };

    const initializeDisk = async () => {
      const serialNumber = prompt("请输入硬盘序列号", "SN123456");
      const totalCapacity = prompt("请输入总容量(GB)", "1000");
      if (!serialNumber || !totalCapacity) return;

      try {
        await diskApi.initialize({
          serialNumber,
          totalCapacity: parseInt(totalCapacity) * 1024 ** 3,
        });
        ElMessage.success("硬盘初始化成功");
        loadDisks();
      } catch (error: any) {
        ElMessage.error(error.msg || "初始化失败");
      }
    };

    const migrateDisk = async (sourceDisk: DiskInfo) => {
      const targetSerial = prompt("请输入目标硬盘序列号", "SN789012");
      if (!targetSerial) return;

      const targetDisk = disks.value.find(
        (d) => d.serialNumber === targetSerial
      );
      if (!targetDisk) {
        ElMessage.warning("目标硬盘不存在，请先初始化");
        return;
      }

      try {
        await ElMessageBox.confirm(
          `确定将 [${sourceDisk.diskId}] 迁移到 [${targetDisk.diskId}] 吗？`,
          "确认迁移",
          { type: "warning" }
        );

        await diskApi.migrate({
          sourceDiskId: sourceDisk.diskId,
          targetDiskId: targetDisk.diskId,
        });
        ElMessage.success("迁移任务已启动");
        loadDisks();
      } catch (error: any) {
        if (error !== "cancel") {
          ElMessage.error(error.msg || "迁移失败");
        }
      }
    };

    const openRemoteDiskDialog = () => {
      remoteDialogVisible.value = true;
      remoteForm.value = {
        smbUrl: "",
        username: "",
        password: "",
        serialNumber: "",
        timeout: 10,
      };
      if (remoteFormRef.value) {
        remoteFormRef.value.resetFields();
      }
    };

    const submitRemoteDisk = async () => {
      if (!remoteFormRef.value) return;
      const valid = await remoteFormRef.value.validate();
      if (!valid) return;

      const loadingInstance = ElLoading.service({
        lock: true,
        text: "正在连接远程硬盘...",
        background: "rgba(0, 0, 0, 0.1)",
      });

      try {
        // 修正：调用正确的API方法scanRemoteDisk
        await diskApi.scanRemoteDisk(remoteForm.value);
        ElMessage.success("远程硬盘添加成功");
        remoteDialogVisible.value = false;
        loadDisks();
      } catch (error: any) {
        ElMessage.error(error.msg || "添加失败，请检查连接信息");
      } finally {
        loadingInstance.close();
      }
    };

    onMounted(() => {
      loadDisks();
    });

    return {
      disks,
      loading,
      scanDisks,
      checkDisks,
      initializeDisk,
      migrateDisk,
      formatCapacity,
      formatStatus,
      remoteDialogVisible,
      remoteForm,
      remoteRules,
      remoteFormRef,
      openRemoteDiskDialog,
      submitRemoteDisk,
    };
  },
});
</script>

<style scoped>
.disk-management {
  padding: 20px;
}

.button-group {
  margin-bottom: 20px;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}

:deep(.el-form-item) {
  margin-bottom: 18px;
}

:deep(.el-table) {
  margin-top: 10px;
}
</style>
