<script setup lang="ts">
import { ref } from "vue";

const selectedFolder = ref<string | null>(null);

const selectFolder = async () => {
  if (window.electronAPI?.selectFolder) {
    selectedFolder.value = await window.electronAPI.selectFolder();
  } else {
    const input = document.createElement("input");
    input.type = "file";
    input.webkitdirectory = true;
    input.onchange = () => {
      if (input.files?.[0]) {
        // 浏览器环境获取目录名
        const path = input.files[0].webkitRelativePath.split("/")[0];
        selectedFolder.value = path || "无法获取路径";
      }
    };
    input.click();
  }
};

if (window.electronAPI) {
  window.electronAPI.onBackendError((event, message) => {
    console.error("Backend error:", message);
    // 这里添加UI错误提示，例如使用Toast组件
  });
}
</script>

<template>
  <!-- 确保模板中所有标签都有正确闭合 -->
  <div>
    <button @click="selectFolder">选择文件夹</button>
    <div v-if="selectedFolder">已选择：{{ selectedFolder }}</div>
    <!-- 确保闭合标签存在 -->
  </div>
</template>
