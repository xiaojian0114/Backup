// src/preload.ts
import { contextBridge, ipcRenderer } from "electron";
import fs from "fs/promises";
import path from "path";

// 暴露API给渲染进程
contextBridge.exposeInMainWorld("electronAPI", {
  // 选择目录
  selectDirectory: async (options: { title: string, defaultPath?: string }) => {
    return ipcRenderer.invoke("select-directory", options);
  },
  // 检查路径是否存在
  checkPathExists: async (path: string) => {
    try {
      await fs.access(path);
      return true;
    } catch {
      return false;
    }
  },
  // 读取目录结构
  readDirectory: async (dirPath: string) => {
    const entries = await fs.readdir(dirPath, { withFileTypes: true });
    return Promise.all(
      entries.map(async (entry) => {
        const fullPath = path.join(dirPath, entry.name);
        return {
          name: entry.name,
          path: fullPath,
          isDirectory: entry.isDirectory(),
        };
      })
    );
  },
});

// IPC事件处理（主进程委托）
ipcRenderer.on("select-directory", async (event, options) => {
  event.returnValue = await ipcRenderer.invoke("select-directory", options);
});
