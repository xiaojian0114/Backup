import { createRouter, createWebHistory } from "vue-router";
import Home from "./views/Home.vue";
import Backup from "./views/Backup.vue"; // 对应备份任务管理页面
import FolderAnalyzer from "./views/FolderAnalyzer.vue";
import Search from "./views/Search.vue";
import DiskManagement from "./views/DiskManagement.vue";

const routes = [
  { path: "/", name: "Home", component: Home },
  { path: "/backup", name: "Backup", component: Backup }, // 备份任务管理
  { path: "/analyzer", name: "FileAnalyzer", component: FolderAnalyzer }, // 备份工具页面
  { path: "/search", name: "Search", component: Search },
  { path: "/disk", name: "DiskManagement", component: DiskManagement },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
