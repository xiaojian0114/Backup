"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const electron_1 = require("electron");
const path_1 = __importDefault(require("path"));
const child_process_1 = require("child_process");
const fs_1 = __importDefault(require("fs"));
const net_1 = __importDefault(require("net"));
const isDev = process.env.NODE_ENV === "development";
const backendPort = 8080;
let mainWindow = null;
let backendProcess = null;
let isAppQuitting = false;
function createWindow() {
    mainWindow = new electron_1.BrowserWindow({
        width: 1200,
        height: 800,
        webPreferences: {
            preload: path_1.default.join(__dirname, "preload.js"),
            nodeIntegration: false,
            contextIsolation: true,
            sandbox: true,
        },
        icon: path_1.default.join(__dirname, "../build/icon.png"),
    });
    electron_1.Menu.setApplicationMenu(null);
    //开发者工具
    mainWindow.webContents.openDevTools();
    if (isDev) {
        mainWindow.loadURL("http://localhost:5173");
    }
    else {
        const indexPath = path_1.default.join(__dirname, "../dist/index.html");
        mainWindow.loadFile(indexPath);
    }
}
// 检查端口是否被占用
function checkPortAvailability(port) {
    return new Promise((resolve) => {
        const server = net_1.default.createServer();
        server.once("error", (err) => resolve(err.code !== "EADDRINUSE"));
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
            mainWindow?.webContents.send("backend-error", `端口 ${backendPort} 被占用`);
            return;
        }
        checkJavaInstalled().then((javaInstalled) => {
            if (!javaInstalled) {
                mainWindow?.webContents.send("backend-error", "未检测到Java环境");
                return;
            }
            const jarPath = getBackendJarPath();
            if (!fs_1.default.existsSync(jarPath)) {
                mainWindow?.webContents.send("backend-error", `后端服务文件缺失: ${jarPath}`);
                return;
            }
            try {
                backendProcess = (0, child_process_1.spawn)("java", ["-jar", jarPath], {
                    stdio: ["ignore", "pipe", "pipe"],
                    env: { ...process.env, PORT: backendPort.toString() },
                    windowsHide: true,
                    detached: false,
                });
                let isBackendStarted = false;
                backendProcess.stdout?.on("data", (data) => {
                    const output = data.toString();
                    if (output.includes("Started")) {
                        isBackendStarted = true;
                        mainWindow?.webContents.send("backend-status", "后端启动成功");
                    }
                });
                backendProcess.stderr?.on("data", (data) => {
                    console.error("后端错误输出:", data.toString());
                });
                backendProcess.on("close", (code, signal) => {
                    console.log(`后端进程关闭，PID: ${backendProcess.pid}, 退出码: ${code}, 终止信号: ${signal || "无"}`);
                    if (isAppQuitting) {
                        console.log("应用退出，正常终止后端");
                    }
                    else if (signal) {
                        mainWindow?.webContents.send("backend-error", `后端被意外终止，信号: ${signal}`);
                        setTimeout(startBackend, 2000);
                    }
                    else if (code !== 0 && !isBackendStarted) {
                        mainWindow?.webContents.send("backend-error", `后端启动失败，退出码: ${code}`);
                    }
                    else if (code === 0 && isBackendStarted) {
                        console.log("后端正常退出");
                    }
                });
                backendProcess.on("error", (err) => {
                    mainWindow?.webContents.send("backend-error", `启动失败: ${err.message}`);
                });
            }
            catch (err) {
                mainWindow?.webContents.send("backend-error", `后端启动异常: ${err.message}`);
            }
        });
    });
}
function getBackendJarPath() {
    return electron_1.app.isPackaged
        ? path_1.default.join(process.resourcesPath, "demo-0.0.1-SNAPSHOT.jar")
        : path_1.default.join(__dirname, "../../backend/target/demo-0.0.1-SNAPSHOT.jar");
}
function checkJavaInstalled() {
    return new Promise((resolve) => {
        (0, child_process_1.spawn)("java", ["-version"])
            .on("error", () => resolve(false))
            .on("close", (code) => resolve(code === 0));
    });
}
electron_1.app.whenReady().then(() => {
    createWindow();
    setTimeout(startBackend, 1000);
    electron_1.app.on("activate", () => {
        if (electron_1.BrowserWindow.getAllWindows().length === 0)
            createWindow();
    });
});
electron_1.app.on("window-all-closed", () => {
    if (process.platform !== "darwin")
        electron_1.app.quit();
});
electron_1.app.on("before-quit", () => {
    isAppQuitting = true;
    if (backendProcess)
        backendProcess.kill();
});
electron_1.ipcMain.handle("select-folder", async () => {
    const { dialog } = await Promise.resolve().then(() => __importStar(require("electron")));
    const result = await dialog.showOpenDialog({ properties: ["openDirectory"] });
    return result.filePaths[0] || null;
});
//# sourceMappingURL=main.js.map