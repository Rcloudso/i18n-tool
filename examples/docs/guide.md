---
title: "快速入门指南"
description: "5 分钟上手 OpenClaw"
---

# 快速入门指南

本指南帮助你在 5 分钟内开始使用 OpenClaw。

## 安装

### 系统要求

- Node.js 18+
- npm 或 yarn
- Git

### 安装步骤

```bash
# 克隆仓库
git clone https://github.com/openclaw/core.git

# 安装依赖
cd core
npm install

# 启动服务
npm run dev
```

## 基础配置

创建 `config.json` 文件：

```json
{
  "gateway": {
    "port": 3000,
    "host": "localhost"
  },
  "providers": {
    "openai": {
      "enabled": true
    }
  }
}
```

## 第一个 Agent

创建一个简单的问候 agent：

```typescript
import { Agent } from '@openclaw/core';

const agent = new Agent({
  name: 'Greeter',
  onMessage: async (msg) => {
    return `Hello, ${msg.user.name}!`;
  }
});

agent.start();
```

## 进阶主题

### 1. 技能系统

OpenClaw 支持可插拔的技能系统：

```typescript
agent.use('weather', weatherSkill);
agent.use('email', emailSkill);
```

### 2. 记忆管理

Agent 拥有长期记忆能力：

- 短期记忆：当前会话上下文
- 长期记忆：跨会话的用户偏好

### 3. 多模态交互

支持多种交互方式：

| 方式 | 支持 |
|------|------|
| 文本 | ✅ |
| 语音 | ✅ |
| 图片 | ✅ |
| 文件 | ✅ |

## 常见问题

**Q: OpenClaw 支持哪些模型？**

A: 支持 OpenAI、Anthropic、Google Gemini 等主流模型。

**Q: 如何扩展功能？**

A: 通过技能（Skill）机制扩展，参考 [技能开发指南](./skill-dev.md)。

## 下一步

- 阅读 [API 文档](https://docs.openclaw.dev)
- 加入 [Discord 社区](https://discord.gg/openclaw)
- 查看 [示例项目](../examples/)
