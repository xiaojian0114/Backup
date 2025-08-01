// @/store/backupStore.ts
import { defineStore } from "pinia";

export const useBackupStore = defineStore("backup", {
  state: () => ({
    sourcePath: "", // 源目录路径
    targetPath: "", // 目标目录路径
  }),
  actions: {
    // 更新源目录路径
    updateSourcePath(path: string) {
      this.sourcePath = path;
      this.persistState(); // 同步到本地存储
    },
    // 更新目标目录路径
    updateTargetPath(path: string) {
      this.targetPath = path;
      this.persistState(); // 同步到本地存储
    },
    // 从本地存储恢复状态
    restoreState() {
      const saved = localStorage.getItem("backupState");
      if (saved) {
        const { sourcePath, targetPath } = JSON.parse(saved);
        this.sourcePath = sourcePath || "";
        this.targetPath = targetPath || "";
      }
    },
    // 保存状态到本地存储
    persistState() {
      localStorage.setItem(
        "backupState",
        JSON.stringify({
          sourcePath: this.sourcePath,
          targetPath: this.targetPath,
        })
      );
    },
  },
});
