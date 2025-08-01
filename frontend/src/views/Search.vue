<template>
  <div>
    <h2>数据检索</h2>
    <el-input v-model="keyword" placeholder="输入文件名或案件编号"></el-input>
    <el-button type="primary" @click="search">搜索</el-button>
    <el-table :data="searchResults" style="width: 100%">
      <el-table-column prop="filename" label="文件名"></el-table-column>
      <el-table-column prop="diskId" label="硬盘ID"></el-table-column>
      <el-table-column prop="targetPath" label="目标路径"></el-table-column>
      <el-table-column prop="backupTime" label="备份时间"></el-table-column>
    </el-table>
  </div>
</template>

<script lang="ts">
import { defineComponent, ref } from "vue";
import { searchApi } from "@/api";
import { SearchResult } from "@/api/types";

export default defineComponent({
  name: "DataSearch",
  setup() {
    const keyword = ref("");
    const searchResults = ref<SearchResult[]>([]);

    const search = async () => {
      if (!keyword.value.trim()) {
        (this as any).$message.warning("请输入搜索关键词");
        return;
      }

      try {
        searchResults.value = await searchApi.query(keyword.value);
        if (searchResults.value.length === 0) {
          (this as any).$message.info("未找到匹配的文件");
        }
      } catch (error) {
        // 错误由API拦截器处理
      }
    };

    return {
      keyword,
      searchResults,
      search,
    };
  },
});
</script>
