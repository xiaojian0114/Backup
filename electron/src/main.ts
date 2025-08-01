import { app, BrowserWindow, ipcMain, Menu } from "electron";
import path from "path";
import { spawn } from "child_process";
import fs from "fs";
import net from "net";

const isDev = process.env.NODE_ENV === "development";
const backendPort = 8080;
let mainWindow: BrowserWindow | null = null;
let backendProcess: any = null;
let isAppQuitting = false;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1200,
    height: 800,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
    },
    icon: path.join(__dirname, "../build/icon.png"),
  });

  Menu.setApplicationMenu(null);
  //开发者工具
  mainWindow.webContents.openDevTools();

  if (isDev) {
    mainWindow.loadURL("http://localhost:5173");
  } else {
    const indexPath = path.join(__dirname, "../dist/index.html");
    mainWindow.loadFile(indexPath);
  }
}

// 检查端口是否被占用
function checkPortAvailability(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once("error", (err: any) => resolve(err.code !== "EADDRINUSE"));
    server.once("listening", () => {
      server.close();
      resolve(true);
    });
    server.listen(port, "localhost");
  });
}

function startBackend() {
  checkPortAvailability(backendPort).then((isPortFree) => {
    if (!isPortFree) {
      mainWindow?.webContents.send(
        "backend-error",
        `端口 ${backendPort} 被占用`
      );
      return;
    }

    checkJavaInstalled().then((javaInstalled) => {
      if (!javaInstalled) {
        mainWindow?.webContents.send("backend-error", "未检测到Java环境");
        return;
      }

      const jarPath = getBackendJarPath();
      if (!fs.existsSync(jarPath)) {
        mainWindow?.webContents.send(
          "backend-error",
          `后端服务文件缺失: ${jarPath}`
        );
        return;
      }

      try {
        backendProcess = spawn("java", ["-jar", jarPath], {
          stdio: ["ignore", "pipe", "pipe"],
          env: { ...process.env, PORT: backendPort.toString() },
          windowsHide: true,
          detached: false,
        });

        let isBackendStarted = false;
        backendProcess.stdout?.on("data", (data: Buffer) => {
          const output = data.toString();
          if (output.includes("Started")) {
            isBackendStarted = true;
            mainWindow?.webContents.send("backend-status", "后端启动成功");
          }
        });

        backendProcess.stderr?.on("data", (data: Buffer) => {
          console.error("后端错误输出:", data.toString());
        });

        backendProcess.on("close", (code: number, signal: NodeJS.Signals) => {
          console.log(
            `后端进程关闭，PID: ${
              backendProcess.pid
            }, 退出码: ${code}, 终止信号: ${signal || "无"}`
          );

          if (isAppQuitting) {
            console.log("应用退出，正常终止后端");
          } else if (signal) {
            mainWindow?.webContents.send(
              "backend-error",
              `后端被意外终止，信号: ${signal}`
            );
            setTimeout(startBackend, 2000);
          } else if (code !== 0 && !isBackendStarted) {
            mainWindow?.webContents.send(
              "backend-error",
              `后端启动失败，退出码: ${code}`
            );
          } else if (code === 0 && isBackendStarted) {
            console.log("后端正常退出");
          }
        });

        backendProcess.on("error", (err: Error) => {
          mainWindow?.webContents.send(
            "backend-error",
            `启动失败: ${err.message}`
          );
        });
      } catch (err) {
        mainWindow?.webContents.send(
          "backend-error",
          `后端启动异常: ${(err as Error).message}`
        );
      }
    });
  });
}

function getBackendJarPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "demo-0.0.1-SNAPSHOT.jar")
    : path.join(__dirname, "../../backend/target/demo-0.0.1-SNAPSHOT.jar");
}

function checkJavaInstalled() {
  return new Promise((resolve) => {
    spawn("java", ["-version"])
      .on("error", () => resolve(false))
      .on("close", (code) => resolve(code === 0));
  });
}

app.whenReady().then(() => {
  createWindow();
  setTimeout(startBackend, 1000);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

app.on("before-quit", () => {
  isAppQuitting = true;
  if (backendProcess) backendProcess.kill();
});

ipcMain.handle("select-folder", async () => {
  const { dialog } = await import("electron");
  const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
  return result.filePaths[0] || null;
});
