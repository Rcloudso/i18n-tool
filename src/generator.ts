// i18n 文件生成器模块

import * as fs from 'fs-extra';
import * as path from 'path';
import { TranslationResult, Config, SUPPORTED_LANGUAGES } from './types';

export class I18nGenerator {
  private config: Config;

  constructor(config: Config) {
    this.config = config;
  }

  /**
   * 生成 i18n 文件
   */
  async generate(translations: TranslationResult[]): Promise<void> {
    await fs.ensureDir(this.config.outputDir);

    for (const lang of this.config.targetLanguages) {
      const langData = this.buildLanguageFile(translations, lang);
      const langDir = path.join(this.config.outputDir, lang);
      
      await fs.ensureDir(langDir);
      
      const outputPath = path.join(langDir, 'translation.json');
      await fs.writeFile(
        outputPath,
        JSON.stringify(langData, null, 2),
        'utf-8'
      );
      
      console.log(`✅ 生成: ${outputPath}`);
    }

    // 生成索引文件
    await this.generateIndexFile();
  }

  /**
   * 构建单个语言文件
   */
  private buildLanguageFile(
    translations: TranslationResult[], 
    lang: string
  ): Record<string, any> {
    const result: Record<string, any> = {};

    for (const item of translations) {
      const keys = item.key.split('_');
      this.setNestedValue(result, keys, item.translations[lang] || item.source);
    }

    return result;
  }

  /**
   * 设置嵌套值
   */
  private setNestedValue(obj: any, keys: string[], value: string): void {
    let current = obj;
    for (let i = 0; i < keys.length - 1; i++) {
      const key = keys[i];
      if (!current[key]) {
        current[key] = {};
      }
      current = current[key];
    }
    current[keys[keys.length - 1]] = value;
  }

  /**
   * 生成索引文件
   */
  private async generateIndexFile(): Promise<void> {
    const indexPath = path.join(this.config.outputDir, 'index.js');
    
    const indexContent = `// Auto-generated i18n index file
const resources = {
${this.config.targetLanguages.map(lang => {
  const langInfo = SUPPORTED_LANGUAGES.find(l => l.code === lang);
  return `  ${lang}: {
    translation: require('./${lang}/translation.json'),
  }, // ${langInfo?.native || lang}`;
}).join('\n')}
};

module.exports = { resources };
`;

    await fs.writeFile(indexPath, indexContent, 'utf-8');
    console.log(`✅ 生成: ${indexPath}`);
  }

  /**
   * 生成迁移指南
   */
  async generateMigrationGuide(translations: TranslationResult[]): Promise<string> {
    const guide = `# i18n 迁移指南

## 📊 扫描结果

共发现 ${translations.length} 个需要国际化的字符串。

## 📁 生成的文件结构

\`\`\`
${this.config.outputDir}/
${this.config.targetLanguages.map(lang => `├── ${lang}/
│   └── translation.json`).join('\n')}
└── index.js
\`\`\`

## 🔧 安装依赖

\`\`\`bash
npm install i18next react-i18next i18next-browser-languagedetector
\`\`\`

## 🚀 React 项目集成

### 1. 创建 i18n 配置文件

\`\`\`typescript
// src/i18n.ts
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import LanguageDetector from 'i18next-browser-languagedetector';
import { resources } from '../locales';

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources,
    fallbackLng: 'en',
    interpolation: {
      escapeValue: false,
    },
  });

export default i18n;
\`\`\`

### 2. 在入口文件引入

\`\`\`typescript
// src/index.tsx
import './i18n';
// ... other imports
\`\`\`

### 3. 使用 t 函数替换硬编码字符串

#### 替换前:
\`\`\`jsx
<button>提交</button>
<p>欢迎使用我们的应用</p>
\`\`\`

#### 替换后:
\`\`\`jsx
import { useTranslation } from 'react-i18next';

function MyComponent() {
  const { t } = useTranslation();
  
  return (
    <>
      <button>{t('submit')}</button>
      <p>{t('welcome_message')}</p>
    </>
  );
}
\`\`\`

## 🔄 Vue 项目集成

### 1. 安装 vue-i18n

\`\`\`bash
npm install vue-i18n@9
\`\`\`

### 2. 创建 i18n 实例

\`\`\`typescript
// src/i18n.ts
import { createI18n } from 'vue-i18n';
import { resources } from './locales';

const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  messages: {
    en: resources.en.translation,
    zh: resources.zh.translation,
    // ... other languages
  },
});

export default i18n;
\`\`\`

### 3. 使用 $t 方法

\`\`\`vue
<template>
  <button>{{ $t('submit') }}</button>
  <p>{{ $t('welcome_message') }}</p>
</template>
\`\`\`

## 📋 生成的翻译键对照表

| 原始文本 | 翻译键 |
|---------|--------|
${translations.slice(0, 20).map(t => `| ${t.source.slice(0, 30)}${t.source.length > 30 ? '...' : ''} | ${t.key} |`).join('\n')}
${translations.length > 20 ? `| ... | ... |\n\n*(仅显示前 20 项，共 ${translations.length} 项)*` : ''}

## ✅ 迁移检查清单

- [ ] 安装 i18next 和相关依赖
- [ ] 复制生成的 locales 目录到项目
- [ ] 创建 i18n.ts 配置文件
- [ ] 在应用入口引入 i18n 配置
- [ ] 逐步替换组件中的硬编码字符串
- [ ] 测试各语言切换功能
- [ ] 添加语言切换 UI 组件

## 📝 注意事项

1. **动态内容**: 使用插值 \`{{variable}}\` 或 \`{variable}\`
2. **复数处理**: 使用 i18next 的 pluralization 功能
3. **上下文**: 相同文本不同含义时，使用上下文区分
4. **测试**: 确保所有语言都经过完整测试

---
*由 github-i18n-tool 自动生成*
`;

    const guidePath = path.join(this.config.outputDir, 'MIGRATION_GUIDE.md');
    await fs.writeFile(guidePath, guide, 'utf-8');
    
    return guidePath;
  }
}
