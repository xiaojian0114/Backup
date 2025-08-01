<template>
  <div id="app">
    <el-menu
      :default-active="activeIndex"
      mode="horizontal"
      @select="handleSelect"
    >
      <el-menu-item index="/">首页</el-menu-item>
      <el-menu-item index="/backup">备份管理</el-menu-item>

      <el-menu-item index="/search">数据检索</el-menu-item>
      <el-menu-item index="/disk">硬盘管理</el-menu-item>
    </el-menu>
    <router-view />
  </div>
</template>

<script>
export default {
  data() {
    return {
      activeIndex: "/",
    };
  },
  methods: {
    handleSelect(key) {
      this.$router.push(key); // 点击菜单导航到对应路由
    },
  },
  watch: {
    // 监听路由变化，同步导航选中状态
    $route(to) {
      this.activeIndex = to.path;
    },
  },
  mounted() {
    // 初始化时设置当前路由为选中状态
    this.activeIndex = this.$route.path;
  },
};
</script>

<style>
#app {
  font-family: Avenir, Helvetica, Arial, sans-serif;
  text-align: center;
}

/* 增加选中项样式，更直观 */
.el-menu-item.is-active {
  color: #1890ff !important;
  font-weight: bold;
}
</style>
