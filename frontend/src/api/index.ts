import axios, { AxiosInstance, AxiosRequestConfig, AxiosResponse } from "axios";
import { ElMessage } from "element-plus";
import {
  DiskInfo,
  InitializeDiskParams,
  MigrateDiskParams,
  BackupTaskParams,
  AnalyzeFolderParams,
  FolderAnalysisResult,
  SimpleBackupResult,
  SearchResult,
  RemoteDiskParams,
  RemoteDiskInfo,
} from "./types";

interface ApiResponse<T = any> {
  code: number;
  msg: string;
  data: T;
}

const request: AxiosInstance = axios.create({
  baseURL: "http://localhost:8080",
  timeout: 10000,
  headers: {
    "Content-Type": "application/json;charset=utf-8",
  },
});

request.interceptors.request.use(
  (config: AxiosRequestConfig) => config,
  (error) => {
    ElMessage.error("请求参数错误");
    return Promise.reject(error);
  }
);

request.interceptors.response.use(
  (response: AxiosResponse<ApiResponse>) => {
    const { code, msg, data } = response.data;
    if (code !== 200) {
      ElMessage.error(msg || "接口请求失败");
      return Promise.reject(new Error(msg));
    }
    return data;
  },
  (error) => {
    const errorMsg =
      error.response?.data?.msg || error.message || "接口请求失败";
    ElMessage.error(errorMsg);
    return Promise.reject(error);
  }
);

export const diskApi = {
  scanDisks: () => request.get<DiskInfo[]>("/api/disk/scan"),
  getDisks: () => request.get<DiskInfo[]>("/api/disks"),
  checkStatus: () => request.get<void>("/api/disk/check"),
  initialize: (params: InitializeDiskParams) =>
    request.post<{ diskId: string }>("/api/disk/initialize", params),
  migrate: (params: MigrateDiskParams) =>
    request.post<void>("/api/disk/migrate", params),
  scanRemoteDisk: (params: RemoteDiskParams) =>
    request.post<RemoteDiskInfo>("/api/disk/remote/scan", params),
  getRemoteDisks: () => request.get<RemoteDiskInfo[]>("/api/disk/remote/list"),
};

export const backupApi = {
  getSourceFiles: (defaultPath: string) =>
    request.post<string[]>("/api/select-file", { defaultPath }),
  createTask: (params: BackupTaskParams) =>
    request.post<{ taskId: string }>("/api/backup", params),
  getProgress: (taskId: string) =>
    request.get<{ progress: number }>("/api/backup/progress", {
      params: { taskId },
    }),
  analyzeFolder: (params: AnalyzeFolderParams) =>
    request.get<FolderAnalysisResult>("/api/analyze", { params }),
  simpleBackup: (source: string, target: string) =>
    request.post<SimpleBackupResult>("/api/backup/simple", { source, target }),
  checkHealth: () => request.get<void>("/api/health"),
};

export const searchApi = {
  query: (keyword: string) =>
    request.get<SearchResult[]>("/api/search", { params: { keyword } }),
};

export const configApi = {
  getConfig: (params: GetConfigParams) =>
    request.get<Record<string, string>>("/api/config", { params }),

  updateConfig: (data: UpdateConfigParams) =>
    request.put<ConfigItem>("/api/config", data),
};

export default {
  diskApi,
  backupApi,
  searchApi,
  configApi,
};
