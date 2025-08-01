const { execSync } = require('child_process');
const path = require('path');
const os = require('os');

// 设置环境变量
process.env.ELECTRON_BUILDER_ALLOW_UNRESOLVED_DEPENDENCIES = 'true';
process.env.USE_SYSTEM_7ZA = 'true';
process.env.ELECTRON_SKIP_BINARY_DOWNLOAD = '1';

// 项目路径
const projectRoot = __dirname;
const backendDir = path.join(projectRoot, 'backend');
const frontendDir = path.join(projectRoot, 'frontend');
const electronDir = path.join(projectRoot, 'electron');

// 构建步骤
try {
  console.log('1. 构建后端...');
  execSync('mvn clean package', { cwd: backendDir, stdio: 'inherit' });
  
  console.log('2. 构建前端...');
  execSync('npm run build', { cwd: frontendDir, stdio: 'inherit' });
  
  console.log('3. 安装 Electron 依赖...');
  execSync('npm install', { cwd: electronDir, stdio: 'inherit' });
  
  console.log('4. 构建 Electron...');
  execSync('npm run build', { cwd: electronDir, stdio: 'inherit' });
  
  console.log('5. 打包应用...');
  execSync('npm run dist', { cwd: electronDir, stdio: 'inherit' });
  
  console.log('✅ 打包成功！');
} catch (error) {
  console.error('❌ 打包失败:', error.message);
  process.exit(1);
}