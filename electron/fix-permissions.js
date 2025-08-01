const fs = require("fs");
const path = require("path");

const cachePath = path.join(
  process.env.LOCALAPPDATA,
  "electron-builder",
  "Cache"
);

// 修复缓存目录权限
function fixCachePermissions() {
  try {
    fs.chmodSync(cachePath, 0o777);
    console.log(`Fixed permissions for: ${cachePath}`);
  } catch (err) {
    console.error(`Error fixing permissions: ${err.message}`);
  }
}

// 删除有问题的缓存文件
function cleanProblematicCache() {
  const problematicFiles = ["winCodeSign", "nsis", "nsis-resources"];

  problematicFiles.forEach((file) => {
    const filePath = path.join(cachePath, file);
    if (fs.existsSync(filePath)) {
      try {
        fs.rmSync(filePath, { recursive: true, force: true });
        console.log(`Removed problematic cache: ${filePath}`);
      } catch (err) {
        console.error(`Error removing cache: ${err.message}`);
      }
    }
  });
}

// 主修复函数
function main() {
  if (!fs.existsSync(cachePath)) {
    fs.mkdirSync(cachePath, { recursive: true });
  }

  fixCachePermissions();
  cleanProblematicCache();
}

main();
