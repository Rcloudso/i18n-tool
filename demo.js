#!/usr/bin/env node
/**
 * i18n-tool 演示脚本 - 无需 API Key
 * 展示文档扫描和预处理功能
 */

const fs = require('fs-extra');
const path = require('path');
const chalk = require('chalk');

const inputDir = process.argv[2] || '../test-target';
const targetDir = path.resolve(inputDir);

async function demo() {
  console.log(chalk.blue('\n📄 i18n-tool 演示模式\n'));
  console.log(chalk.cyan(`📁 扫描目录: ${targetDir}\n`));

  // 递归查找所有 Markdown 文件
  const mdFiles = [];
  
  async function findMarkdown(dir, baseDir = dir) {
    const items = await fs.readdir(dir);
    
    for (const item of items) {
      const fullPath = path.join(dir, item);
      const stat = await fs.stat(fullPath);
      
      if (stat.isDirectory() && item !== 'node_modules' && item !== '.git') {
        await findMarkdown(fullPath, baseDir);
      } else if (stat.isFile() && item.endsWith('.md')) {
        mdFiles.push(fullPath);
      }
    }
  }

  await findMarkdown(targetDir);

  console.log(chalk.green(`✅ 发现 ${mdFiles.length} 个 Markdown 文件\n`));

  // 分析每个文件
  let totalChars = 0;
  let totalLines = 0;
  
  for (const file of mdFiles) {
    const content = await fs.readFile(file, 'utf-8');
    const lines = content.split('\n').length;
    const chars = content.length;
    const relativePath = path.relative(targetDir, file);
    
    totalChars += chars;
    totalLines += lines;
    
    console.log(chalk.yellow(`  📄 ${relativePath}`));
    console.log(`     行数: ${lines}, 字符: ${chars}`);
    
    // 提取前 3 个标题
    const headings = content.match(/^#{1,3}\s+.+$/gm) || [];
    if (headings.length > 0) {
      console.log(`     主要标题:`);
      headings.slice(0, 3).forEach(h => {
        console.log(`       ${h.slice(0, 50)}${h.length > 50 ? '...' : ''}`);
      });
    }
    console.log('');
  }

  // 统计信息
  console.log(chalk.blue('📊 统计信息:'));
  console.log(`  总文件数: ${mdFiles.length}`);
  console.log(`  总行数: ${totalLines}`);
  console.log(`  总字符数: ${totalChars}`);
  console.log(`  预计翻译字符数 (去重后估计): ~${Math.round(totalChars * 0.6)}\n`);

  // 演示输出结构
  console.log(chalk.blue('📁 预计输出结构:'));
  const languages = [
    { code: 'en', name: 'English' },
    { code: 'zh-CN', name: '简体中文' },
    { code: 'es', name: 'Español' },
    { code: 'fr', name: 'Français' },
    { code: 'ru', name: 'Русский' },
  ];

  languages.forEach(lang => {
    console.log(`  ${lang.code}/`);
    mdFiles.forEach(file => {
      const relativePath = path.relative(targetDir, file);
      console.log(`    └── ${relativePath}`);
    });
  });

  console.log(chalk.green('\n✅ 扫描完成！\n'));
  console.log(chalk.yellow('💡 要进行实际翻译，请运行:'));
  console.log(chalk.cyan('  npx i18n-tool docs --input <目录> --api-key <YOUR_API_KEY>\n'));
}

demo().catch(console.error);
