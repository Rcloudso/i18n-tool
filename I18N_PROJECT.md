# I18N_PROJECT.md - GitHub 自动 i18n 工具项目文档

## 项目目标
为开源项目自动添加多语言支持（英语/中文/西班牙语/法语/俄语）。

## 支持语言
- en - English
- zh - 中文
- es - Español
- fr - Français
- ru - Русский

## 技术栈
- Node.js/TypeScript
- Babel AST 解析
- 多提供商翻译 API（OpenAI/Anthropic/Gemini）
- i18next 格式输出

## 工作流程
1. 解析目标仓库结构
2. AST 扫描识别硬编码字符串
3. 调用翻译 API（用户提供 key）
4. 生成 locales/[lang]/translation.json
5. 输出迁移指南

## 安全规范
- 绝不存储用户 API Key
- 仅使用环境变量或临时传入

## 待办清单

### Phase 1: 基础框架 ✅
- [x] package.json 和依赖配置
- [x] TypeScript 配置
- [x] 项目目录结构

### Phase 2: 核心模块 🔄
- [ ] AST 扫描器实现
- [ ] 多提供商翻译模块
- [ ] i18n 文件生成器
- [ ] CLI 界面

### Phase 3: 测试与文档
- [ ] 单元测试
- [ ] 示例项目
- [ ] 完整文档

## 状态
当前进度: Phase 2 - 核心模块开发中

## 注意事项
- 该文件由主会话只读，子代理不编辑
- 执行日志请写入 memory/i18n-log.md
