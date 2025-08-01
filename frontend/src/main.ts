import { createApp } from "vue";
import { createPinia } from "pinia"; // 导入 Pinia
import App from "./App.vue";
import router from "./router";
import ElementPlus from "element-plus";
import "element-plus/dist/index.css";

// 创建 Pinia 实例
const pinia = createPinia();

// 创建 Vue 应用
const app = createApp(App);

// 安装插件（顺序很重要：Pinia → 路由 → 其他插件）
app.use(pinia); // 先安装 Pinia
app.use(router);
app.use(ElementPlus);

// 挂载应用
app.mount("#app");
