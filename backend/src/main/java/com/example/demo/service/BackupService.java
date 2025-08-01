package com.example.demo.service;

import com.example.demo.entity.BackupLog;
import com.example.demo.entity.BackupTask;
import com.example.demo.entity.Config;
import com.example.demo.entity.HardDisk;
import com.example.demo.repository.BackupLogRepository;
import com.example.demo.repository.BackupTaskRepository;
import com.example.demo.repository.ConfigRepository;
import com.example.demo.repository.HardDiskRepository;
import com.example.demo.util.ChecksumUtil;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.io.*;
import java.nio.file.*;
import java.nio.file.attribute.PosixFilePermission;
import java.time.LocalDateTime;
import java.util.*;
import java.util.regex.Pattern;

@Service
public class BackupService {
    @Autowired
    private BackupTaskRepository taskRepository;
    @Autowired
    private BackupLogRepository logRepository;
    @Autowired
    private HardDiskRepository diskRepository;
    @Autowired
    private ConfigRepository configRepository;

    // 判断当前系统是否为Windows
    private static final boolean IS_WINDOWS = System.getProperty("os.name").toLowerCase().contains("win");

    private long getMigrationThreshold() {
        Config thresholdConfig = configRepository.findByConfigKey("migration_threshold");
        return thresholdConfig != null ? Long.parseLong(thresholdConfig.getConfigValue()) : 50L * 1024 * 1024 * 1024; // 默认 50GB
    }

    public void executeBackup(BackupTask task, HardDisk targetDisk) throws Exception {
        System.out.println("【DEBUG】开始执行备份任务，源路径: " + task.getSourcePath());
        System.out.println("【DEBUG】目标盘挂载点: " + targetDisk.getMountPoint() + "，目标盘ID: " + targetDisk.getId());

        File sourceFile = new File(task.getSourcePath());

        // 源文件对象及权限预检查
        preCheckSourceFile(sourceFile);

        // 验证目标磁盘容量
        long requiredSpace = sourceFile.length() * task.getBackupCount();
        System.out.println("【DEBUG】源文件大小: " + sourceFile.length() + " bytes，需备份次数: " + task.getBackupCount() + "，所需空间: " + requiredSpace + " bytes");
        if (targetDisk.getAvailableCapacity() < requiredSpace || targetDisk.getAvailableCapacity() < getMigrationThreshold()) {
            String errorMsg = String.format("目标磁盘容量不足（可用: %d bytes，所需: %d bytes，阈值: %d bytes）",
                    targetDisk.getAvailableCapacity(), requiredSpace, getMigrationThreshold());
            System.err.println("【容量检查失败】" + errorMsg);
            throw new IllegalStateException(errorMsg);
        }

        // 保存任务到数据库
        System.out.println("【数据库操作】保存备份任务: " + task);
        task = taskRepository.save(task);
        System.out.println("【数据库操作】任务保存成功, ID: " + task.getId());



        // 检查是否为案件文件夹
        boolean isCaseFolder = isCaseFolder(sourceFile);
        System.out.println("【文件夹类型检查】" + sourceFile.getAbsolutePath() + " 是否为案件文件夹: " + isCaseFolder);

        // 检查敏感关键词
        Config sensitiveConfig = configRepository.findByConfigKey("sensitive_keywords");
        boolean isSensitive = sensitiveConfig != null && Pattern.compile(sensitiveConfig.getConfigValue()).matcher(sourceFile.getName()).find();
        System.out.println("【敏感文件检查】关键词配置: " + (sensitiveConfig != null ? sensitiveConfig.getConfigValue() : "未配置") + "，是否敏感: " + isSensitive);
        if (isSensitive) {
            task.setSensitive(true);
            task.setBackupCount(2);
            taskRepository.save(task);
            System.out.println("【敏感文件处理】已更新任务为敏感文件，备份次数调整为: 2");
        }

        // 去重检查
        String checksum = ChecksumUtil.calculateSHA256(sourceFile);
        System.out.println("【去重检查】源文件SHA256: " + checksum);
        if (logRepository.findByChecksum(checksum) != null) {
            System.out.println("【去重检查】文件已备份，跳过: " + sourceFile.getName());
            return;
        }

        // 执行备份
        if (isCaseFolder) {
            // 案件文件夹整体备份
            System.out.println("【备份执行】开始备份案件文件夹: " + sourceFile.getAbsolutePath());
            backupCaseFolder(sourceFile, task, targetDisk, checksum);
        } else {
            // 单文件备份
            System.out.println("【备份执行】开始备份单文件: " + sourceFile.getAbsolutePath() + "，共备份 " + task.getBackupCount() + " 次");
            for (int i = 1; i <= task.getBackupCount(); i++) {
                // 目标路径兼容Windows分隔符
                String targetPath = String.format("%s%s%s%s",
                        targetDisk.getMountPoint(),
                        File.separator,
                        sourceFile.getName(),
                        i > 1 ? "_copy" + i : "");
                System.out.println("【备份执行】第 " + i + " 次备份目标路径: " + targetPath);
                backupFile(sourceFile, targetPath, task, targetDisk, checksum, i);
            }
        }

        // 更新硬盘可用容量
        long usedSpace = sourceFile.length() * task.getBackupCount();
        targetDisk.setAvailableCapacity(targetDisk.getAvailableCapacity() - usedSpace);
        diskRepository.save(targetDisk);
        System.out.println("【磁盘更新】目标磁盘可用容量更新: " + targetDisk.getAvailableCapacity() + " bytes（已使用: " + usedSpace + " bytes）");

        // 生成索引
        generateIndex(task.getId());
    }

    /**
     * 源文件预检查（存在性、可读性、是否被占用）
     */
    private void preCheckSourceFile(File sourceFile) throws Exception {
        if (!sourceFile.exists()) {
            String errorMsg = "源路径不存在: " + sourceFile.getAbsolutePath();
            System.err.println("【路径检查失败】" + errorMsg);
            throw new IllegalArgumentException(errorMsg);
        }

        // 检查是否可读取
        if (!sourceFile.canRead()) {
            String errorMsg = "源文件不可读（无权限）: " + sourceFile.getAbsolutePath() + "，请确认文件权限或以管理员身份运行";
            System.err.println("【权限检查失败】" + errorMsg);
            throw new SecurityException(errorMsg);
        }

        // 检查是否为目录且可执行（列出内容）
        if (sourceFile.isDirectory() && !sourceFile.canExecute()) {
            String errorMsg = "源目录不可访问（无权限列出内容）: " + sourceFile.getAbsolutePath();
            System.err.println("【权限检查失败】" + errorMsg);
            throw new SecurityException(errorMsg);
        }

        // 尝试打开文件（检查是否被占用）
        if (sourceFile.isFile()) {
            try (RandomAccessFile raf = new RandomAccessFile(sourceFile, "r")) {
                System.out.println("【文件占用检查】源文件可正常打开，未被占用: " + sourceFile.getAbsolutePath());
            } catch (IOException e) {
                String errorMsg = "源文件被占用或无法打开: " + sourceFile.getAbsolutePath() + "，错误: " + e.getMessage();
                System.err.println("【文件占用检查失败】" + errorMsg);
                throw new IOException(errorMsg, e);
            }
        }
    }

    private boolean isCaseFolder(File file) {
        if (!file.isDirectory()) {
            return false;
        }
        String[] caseSubfolders = {"镜像", "录屏", "截图", "数据报告"};
        for (String subfolder : caseSubfolders) {
            File subDir = new File(file, subfolder);
            if (subDir.exists() && subDir.isDirectory()) {
                System.out.println("【案件文件夹判断】匹配子目录: " + subDir.getAbsolutePath());
                return true;
            }
        }
        return false;
    }

    private void backupFile(File sourceFile, String targetPath, BackupTask task, HardDisk disk, String checksum, int copyIndex) throws Exception {
        BackupLog log = new BackupLog();
        log.setTaskId(task.getId());
        log.setFilename(sourceFile.getName());
        log.setDiskId(disk.getId());
        log.setTargetPath(targetPath);
        log.setChecksum(checksum);
        log.setStatus("RUNNING");
        log.setTransferOffset(0L);
        log.setBackupTime(LocalDateTime.now().toString());
        logRepository.save(log);
        System.out.println("【备份日志】已创建日志记录，日志ID: " + log.getId() + "，目标路径: " + targetPath);

        try {
            // 确保目标路径目录存在（兼容Windows分隔符）
            Path targetDir = Paths.get(targetPath).getParent();
            Files.createDirectories(targetDir);
            System.out.println("【目录创建】已确保目标目录存在: " + targetDir.toAbsolutePath());

            // 断点续传
            try (RandomAccessFile source = new RandomAccessFile(sourceFile, "r");
                 RandomAccessFile target = new RandomAccessFile(targetPath, "rw")) {
                source.seek(log.getTransferOffset());
                target.seek(log.getTransferOffset());
                byte[] buffer = new byte[8192];
                int bytesRead;
                long totalRead = 0;
                while ((bytesRead = source.read(buffer)) != -1) {
                    target.write(buffer, 0, bytesRead);
                    totalRead += bytesRead;
                    log.setTransferOffset(log.getTransferOffset() + bytesRead);
                    // 每读取100MB更新一次日志（减少数据库操作）
                    if (totalRead % (100 * 1024 * 1024) == 0) {
                        logRepository.save(log);
                        System.out.println("【备份进度】日志ID: " + log.getId() + "，已传输: " + totalRead / (1024 * 1024) + " MB");
                    }
                }
                logRepository.save(log); // 最后一次更新
                System.out.println("【备份进度】日志ID: " + log.getId() + "，传输完成，总大小: " + totalRead + " bytes");
            }

            // 校验完整性
            String targetChecksum = ChecksumUtil.calculateSHA256(new File(targetPath));
            if (!checksum.equals(targetChecksum)) {
                log.setStatus("FAILED");
                logRepository.save(log);
                String errorMsg = "校验和不匹配，源文件: " + checksum + "，目标文件: " + targetChecksum + "，路径: " + targetPath;
                System.err.println("【校验失败】" + errorMsg);
                throw new Exception(errorMsg);
            }
            System.out.println("【校验成功】目标文件校验和匹配: " + targetPath);

            // Windows系统不支持Posix权限，仅在非Windows系统设置
            if (!IS_WINDOWS && targetPath.endsWith(".zip")) {
                Set<PosixFilePermission> perms = new HashSet<>();
                perms.add(PosixFilePermission.OWNER_READ);
                perms.add(PosixFilePermission.OWNER_WRITE);
                Files.setPosixFilePermissions(Paths.get(targetPath), perms);
                System.out.println("【权限设置】已为ZIP文件设置Posix权限: " + targetPath);
            }

            // 如果是MOVE模式，删除源文件
            if ("MOVE".equals(task.getBackupMode())) {
                Files.deleteIfExists(sourceFile.toPath());
                System.out.println("【MOVE模式】已删除源文件: " + sourceFile.getAbsolutePath());
            }

            log.setStatus("SUCCESS");
            logRepository.save(log);
            System.out.println("【备份成功】日志ID: " + log.getId() + "，文件: " + targetPath);
        } catch (Exception e) {
            log.setStatus("FAILED");
            logRepository.save(log);
            String errorMsg = "备份文件失败，目标路径: " + targetPath + "，错误: " + e.getMessage();
            System.err.println("【备份失败】" + errorMsg);
            throw new Exception(errorMsg, e);
        }
    }

    private void backupCaseFolder(File sourceFolder, BackupTask task, HardDisk disk, String checksum) throws Exception {
        Path sourcePath = sourceFolder.toPath();
        Path targetBasePath = Paths.get(disk.getMountPoint(), sourceFolder.getName());
        System.out.println("【文件夹备份】源文件夹: " + sourcePath.toAbsolutePath() + "，目标根路径: " + targetBasePath.toAbsolutePath());

        // 递归复制文件夹
        Files.walk(sourcePath).forEach(source -> {
            try {
                Path target = targetBasePath.resolve(sourcePath.relativize(source));
                if (Files.isDirectory(source)) {
                    Files.createDirectories(target);
                    System.out.println("【文件夹创建】已创建目录: " + target.toAbsolutePath());
                } else {
                    String targetPath = target.toString();
                    String fileChecksum = ChecksumUtil.calculateSHA256(source.toFile());
                    if (logRepository.findByChecksum(fileChecksum) != null) {
                        System.out.println("【去重跳过】文件已备份，跳过: " + source.getFileName());
                        return;
                    }

                    BackupLog log = new BackupLog();
                    log.setTaskId(task.getId());
                    log.setFilename(source.getFileName().toString());
                    log.setDiskId(disk.getId());
                    log.setTargetPath(targetPath);
                    log.setChecksum(fileChecksum);
                    log.setStatus("RUNNING");
                    log.setTransferOffset(0L);
                    log.setBackupTime(LocalDateTime.now().toString());
                    logRepository.save(log);
                    System.out.println("【文件夹备份日志】已创建日志，日志ID: " + log.getId() + "，文件: " + source.getFileName());

                    try (RandomAccessFile src = new RandomAccessFile(source.toFile(), "r");
                         RandomAccessFile tgt = new RandomAccessFile(target.toFile(), "rw")) {
                        src.seek(log.getTransferOffset());
                        tgt.seek(log.getTransferOffset());
                        byte[] buffer = new byte[8192];
                        int bytesRead;
                        while ((bytesRead = src.read(buffer)) != -1) {
                            tgt.write(buffer, 0, bytesRead);
                            log.setTransferOffset(log.getTransferOffset() + bytesRead);
                            logRepository.save(log);
                        }
                    }

                    String targetChecksum = ChecksumUtil.calculateSHA256(target.toFile());
                    if (!fileChecksum.equals(targetChecksum)) {
                        log.setStatus("FAILED");
                        logRepository.save(log);
                        String errorMsg = "文件夹内文件校验失败: " + source.getFileName() + "，路径: " + targetPath;
                        System.err.println("【校验失败】" + errorMsg);
                        throw new Exception(errorMsg);
                    }

                    // 非Windows系统设置ZIP权限
                    if (!IS_WINDOWS && targetPath.endsWith(".zip")) {
                        Set<PosixFilePermission> perms = new HashSet<>();
                        perms.add(PosixFilePermission.OWNER_READ);
                        perms.add(PosixFilePermission.OWNER_WRITE);
                        Files.setPosixFilePermissions(target, perms);
                    }

                    if ("MOVE".equals(task.getBackupMode())) {
                        Files.deleteIfExists(source);
                        System.out.println("【MOVE模式】已删除源文件: " + source.toAbsolutePath());
                    }

                    log.setStatus("SUCCESS");
                    logRepository.save(log);
                    System.out.println("【文件夹备份成功】日志ID: " + log.getId() + "，文件: " + source.getFileName());
                }
            } catch (Exception e) {
                String errorMsg = "文件夹备份失败，文件: " + source.toAbsolutePath() + "，错误: " + e.getMessage();
                System.err.println("【文件夹备份失败】" + errorMsg);
                throw new RuntimeException(errorMsg, e);
            }
        });

        // 敏感文件额外备份
        if (task.getSensitive()) {
            Path copyPath = Paths.get(disk.getMountPoint(), sourceFolder.getName() + "_copy2");
            System.out.println("【敏感文件备份】开始额外备份到: " + copyPath.toAbsolutePath());
            Files.walk(sourcePath).forEach(source -> {
                try {
                    Path target = copyPath.resolve(sourcePath.relativize(source));
                    if (Files.isDirectory(source)) {
                        Files.createDirectories(target);
                    } else {
                        backupFile(source.toFile(), target.toString(), task, disk, ChecksumUtil.calculateSHA256(source.toFile()), 2);
                    }
                } catch (Exception e) {
                    String errorMsg = "敏感文件额外备份失败，文件: " + source.toAbsolutePath();
                    System.err.println("【敏感备份失败】" + errorMsg);
                    throw new RuntimeException(errorMsg, e);
                }
            });
        }
    }

    private void generateIndex(Long taskId) throws Exception {
        Iterable<BackupLog> logs = logRepository.findAllByTaskId(taskId);
        Workbook workbook = new XSSFWorkbook();
        Sheet sheet = workbook.createSheet("Backup Index");

        // 创建表头
        Row header = sheet.createRow(0);
        header.createCell(0).setCellValue("ID");
        header.createCell(1).setCellValue("Filename");
        header.createCell(2).setCellValue("Disk ID");
        header.createCell(3).setCellValue("Target Path");
        header.createCell(4).setCellValue("Backup Time");
        header.createCell(5).setCellValue("Checksum");

        // 填充数据
        int rowNum = 1;
        for (BackupLog log : logs) {
            Row row = sheet.createRow(rowNum++);
            row.createCell(0).setCellValue(log.getId());
            row.createCell(1).setCellValue(log.getFilename());
            row.createCell(2).setCellValue(log.getDiskId());
            row.createCell(3).setCellValue(log.getTargetPath());
            row.createCell(4).setCellValue(log.getBackupTime());
            row.createCell(5).setCellValue(log.getChecksum());
        }

        // 保存索引文件（使用用户目录下的backup文件夹，避免根目录权限问题）
        String userHome = System.getProperty("user.home"); // 用户主目录（如C:\Users\18361）
        String indexDir = userHome + File.separator + "backup" + File.separator + "indexes";
        Path indexDirPath = Paths.get(indexDir);
        Files.createDirectories(indexDirPath); // 确保目录存在
        String indexPath = indexDir + File.separator + "index_" + taskId + ".xlsx";

        try (FileOutputStream fos = new FileOutputStream(indexPath)) {
            workbook.write(fos);
        }
        workbook.close();
        System.out.println("【索引生成】已保存索引文件到: " + indexPath);

        // 更新 backup_log.index_path
        for (BackupLog log : logs) {
            log.setIndexPath(indexPath);
            logRepository.save(log);
        }

        // 同步到目标盘（使用目标盘的index目录）
        if (logs.iterator().hasNext()) {
            Path targetIndexPath = Paths.get(logs.iterator().next().getTargetPath())
                    .getParent()
                    .resolve("indexes")
                    .resolve("index_" + taskId + ".xlsx");
            Files.createDirectories(targetIndexPath.getParent());
            Files.copy(Paths.get(indexPath), targetIndexPath, StandardCopyOption.REPLACE_EXISTING);
            System.out.println("【索引同步】已同步索引到目标盘: " + targetIndexPath);
        }
    }

    // 添加 getter 方法
    public BackupLogRepository getLogRepository() {
        return logRepository;
    }

    public HardDiskRepository getDiskRepository() {
        return diskRepository;
    }
}