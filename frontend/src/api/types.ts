export interface DiskInfo {
  id?: number;
  diskId: string;
  serialNumber: string;
  mountPoint: string;
  totalCapacity: number; // 字节
  availableCapacity: number; // 字节
  status: "ACTIVE" | "PENDING" | "ARCHIVED" | "ERROR" | "REMOTE"; // 包含远程状态
}

export interface InitializeDiskParams {
  serialNumber: string;
  totalCapacity: number; // 字节
}

export interface MigrateDiskParams {
  sourceDisk: DiskInfo;
  targetDisk: DiskInfo;
}

export interface BackupTaskParams {
  sourceDiskId: string;
  sourcePath: string;
  targetDiskId: string;
  targetPath: string;
  backupMode: "COPY" | "MOVE";
}

export interface AnalyzeFolderParams {
  path: string;
  query?: string;
  keywords?: string;
}

export interface FileNode {
  name: string;
  path: string;
  directory: boolean;
  size?: number;
  lastModifiedTime?: number;
  isSensitive?: boolean;
  contentPreview?: string;
  children?: FileNode[];
  isExpanded?: boolean;
  childrenLoaded?: boolean;
}

export interface FolderStats {
  totalFiles: number;
  totalDirectories: number;
  sensitiveFiles: number;
  totalSize: number;
}

export interface FolderAnalysisResult {
  rootNode: FileNode;
  stats: FolderStats;
}

export interface SimpleBackupResult {
  fileCount: number;
}

export interface SearchResult {
  filename: string;
  diskId: string;
  targetPath: string;
  backupTime: string;
}

export interface RemoteDiskParams {
  smbUrl: string; // 格式：smb://IP/共享目录
  username: string;
  password: string;
  serialNumber: string;
  timeout?: number; // 秒，默认10
}

export interface RemoteDiskInfo extends DiskInfo {
  remoteType: "SMB";
  smbUrl: string;
}

export interface ConfigItem {
  configKey: string;
  configValue: string;
  description: string;
}

export interface GetConfigParams {
  keys: string; // 逗号分隔key列表，如"sensitive_keywords,last_file_access_time"
}

export interface UpdateConfigParams {
  key: string;
  value: string;
}
