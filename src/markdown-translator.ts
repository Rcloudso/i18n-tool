// Markdown 文档翻译模块 - 支持纯文档型开源项目

import * as fs from 'fs-extra';
import * as path from 'path';
import MarkdownIt from 'markdown-it';
import { Translator } from './translator';
import { Config, SUPPORTED_LANGUAGES } from './types';

export interface MarkdownTranslationOptions {
  inputDir: string;
  outputDir: string;
  targetLanguages: string[];
  apiKey: string;
  provider: 'openai' | 'anthropic' | 'gemini';
  model?: string;
}

export interface MarkdownFile {
  path: string;
  content: string;
  tokens: any[];
}

export interface TranslationTask {
  type: 'text' | 'code' | 'frontmatter';
  content: string;
  context?: string;
}

export class MarkdownTranslator {
  private md: MarkdownIt;
  private translator: Translator;
  private config: MarkdownTranslationOptions;
  private terminology: Map<string, string>;

  constructor(options: MarkdownTranslationOptions) {
    this.config = options;
    this.md = new MarkdownIt({
      html: true,
      linkify: true,
      typographer: true,
    });
    this.terminology = new Map();
    
    // 创建临时翻译器配置
    const translatorConfig: Config = {
      sourcePath: options.inputDir,
      provider: options.provider,
      apiKey: options.apiKey,
      targetLanguages: options.targetLanguages,
      outputDir: options.outputDir,
      fileExtensions: ['md'],
      model: options.model,
    };
    
    this.translator = new Translator(translatorConfig);
  }

  /**
   * 翻译整个文档目录
   */
  async translateDocs(): Promise<void> {
    const { inputDir, outputDir, targetLanguages } = this.config;

    // 获取所有 Markdown 文件
    const mdFiles = await this.getMarkdownFiles(inputDir);
    console.log(`📄 找到 ${mdFiles.length} 个 Markdown 文件`);

    // 创建输出目录结构
    await this.createOutputStructure(outputDir, targetLanguages);

    // 处理每个语言
    for (const lang of targetLanguages) {
      console.log(`\n🌐 处理语言: ${lang}`);
      const langDir = lang === 'en' ? 'en' : lang;
      const langOutputDir = path.join(outputDir, langDir);

      for (const file of mdFiles) {
        try {
          // 英文直接复制，其他语言翻译
          if (lang === 'en') {
            await this.copyFile(file.path, path.join(langOutputDir, path.relative(inputDir, file.path)));
          } else {
            await this.translateFile(file, lang, langOutputDir);
          }
          console.log(`  ✓ ${path.basename(file.path)}`);
        } catch (error) {
          console.warn(`  ⚠️ 翻译失败: ${path.basename(file.path)}`, error);
        }
      }
    }

    console.log('\n✅ 文档翻译完成！');
    console.log(`📁 输出目录: ${outputDir}`);
  }

  /**
   * 获取所有 Markdown 文件
   */
  private async getMarkdownFiles(dir: string): Promise<MarkdownFile[]> {
    const files: MarkdownFile[] = [];
    const entries = await fs.readdir(dir, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = path.join(dir, entry.name);
      
      if (entry.isDirectory()) {
        // 递归处理子目录
        const subFiles = await this.getMarkdownFiles(fullPath);
        files.push(...subFiles);
      } else if (entry.name.endsWith('.md')) {
        const content = await fs.readFile(fullPath, 'utf-8');
        const tokens = this.md.parse(content, {});
        files.push({ path: fullPath, content, tokens });
      }
    }

    return files;
  }

  /**
   * 创建输出目录结构
   */
  private async createOutputStructure(outputDir: string, languages: string[]): Promise<void> {
    await fs.ensureDir(outputDir);
    
    for (const lang of languages) {
      const langDir = lang === 'en' ? 'en' : lang;
      await fs.ensureDir(path.join(outputDir, langDir));
    }
  }

  /**
   * 复制文件
   */
  private async copyFile(src: string, dest: string): Promise<void> {
    await fs.ensureDir(path.dirname(dest));
    await fs.copy(src, dest, { overwrite: true });
  }

  /**
   * 翻译单个文件
   */
  private async translateFile(file: MarkdownFile, targetLang: string, outputDir: string): Promise<void> {
    const relativePath = path.relative(this.config.inputDir, file.path);
    const outputPath = path.join(outputDir, relativePath);
    
    await fs.ensureDir(path.dirname(outputPath));
    
    // 解析并翻译内容
    const translatedContent = await this.translateContent(file.content, targetLang);
    
    await fs.writeFile(outputPath, translatedContent, 'utf-8');
  }

  /**
   * 翻译内容 - 保持 Markdown 结构
   */
  private async translateContent(content: string, targetLang: string): Promise<string> {
    const langInfo = SUPPORTED_LANGUAGES.find(l => l.code === targetLang);
    const langName = langInfo?.native || targetLang;
    
    // 解析 frontmatter
    const frontmatterMatch = content.match(/^---\n([\s\S]*?)\n---\n/);
    let frontmatter = '';
    let bodyContent = content;
    
    if (frontmatterMatch) {
      frontmatter = frontmatterMatch[0];
      bodyContent = content.slice(frontmatterMatch[0].length);
    }

    // 使用标记保护代码块
    const codeBlocks: string[] = [];
    const protectedContent = bodyContent.replace(
      /(```[\s\S]*?```|`[^`]+`)/g,
      (match) => {
        codeBlocks.push(match);
        return `___CODE_BLOCK_${codeBlocks.length - 1}___`;
      }
    );

    // 使用标记保护链接和图片
    const links: Array<{ full: string; text: string }> = [];
    const protectedLinks = protectedContent.replace(
      /(!?\[([^\]]*)\]\([^)]+\))/g,
      (match, full, text) => {
        links.push({ full, text });
        return `___LINK_${links.length - 1}___`;
      }
    );

    // 分段翻译
    const paragraphs = protectedLinks.split('\n\n');
    const translatedParagraphs: string[] = [];

    for (const paragraph of paragraphs) {
      if (paragraph.trim() === '') {
        translatedParagraphs.push(paragraph);
        continue;
      }

      // 检查是否是标题行
      const headingMatch = paragraph.match(/^(#{1,6}\s+)(.+)$/);
      if (headingMatch) {
        const prefix = headingMatch[1];
        const text = headingMatch[2].replace(/___LINK_(\d+)___/g, (match: string, idx: string) => {
          const linkIdx = parseInt(idx);
          return links[linkIdx]?.text || '';
        });
        const translated = await this.translateText(text, langName);
        translatedParagraphs.push(prefix + translated);
        continue;
      }

      // 检查是否是列表项
      const listMatch = paragraph.match(/^(\s*[-*+]\s+)(.+)$/m);
      if (listMatch && paragraph.split('\n').every(line => line.trim() === '' || line.match(/^(\s*[-*+]\s+|\s{2,})/))) {
        // 处理列表
        const lines = paragraph.split('\n');
        const translatedLines: string[] = [];
        
        for (const line of lines) {
          const itemMatch = line.match(/^(\s*[-*+]\s+)(.+)$/);
          if (itemMatch) {
            const prefix = itemMatch[1];
            const text = itemMatch[2].replace(/___LINK_(\d+)___/g, (match: string, idx: string) => {
              const linkIdx = parseInt(idx);
              return links[linkIdx]?.text || '';
            });
            const translated = await this.translateText(text, langName);
            translatedLines.push(prefix + translated);
          } else {
            translatedLines.push(line);
          }
        }
        
        translatedParagraphs.push(translatedLines.join('\n'));
        continue;
      }

      // 普通段落翻译
      const textToTranslate = paragraph.replace(/___LINK_(\d+)___/g, (match: string, idx: string) => {
        const linkIdx = parseInt(idx);
        return links[linkIdx]?.text || '';
      });
      
      const translated = await this.translateText(textToTranslate, langName);
      translatedParagraphs.push(translated);
    }

    // 还原链接
    let finalContent = translatedParagraphs.join('\n\n');
    finalContent = finalContent.replace(/___LINK_(\d+)___/g, (match, idx) => {
      const linkIdx = parseInt(idx);
      return links[linkIdx]?.full || '';
    });

    // 还原代码块
    finalContent = finalContent.replace(/___CODE_BLOCK_(\d+)___/g, (match, idx) => {
      return codeBlocks[parseInt(idx)] || '';
    });

    // 组合 frontmatter 和正文
    if (frontmatter) {
      // 翻译 frontmatter 中的 title 和 description
      const translatedFrontmatter = await this.translateFrontmatter(frontmatter, langName);
      return translatedFrontmatter + finalContent;
    }

    return finalContent;
  }

  /**
   * 翻译 frontmatter
   */
  private async translateFrontmatter(frontmatter: string, langName: string): Promise<string> {
    // 提取并翻译 title 和 description
    let translated = frontmatter;
    
    const titleMatch = frontmatter.match(/^(title:\s*)(.+)$/m);
    if (titleMatch) {
      const prefix = titleMatch[1];
      const text = titleMatch[2].replace(/^["']|["']$/g, '');
      const translatedTitle = await this.translateText(text, langName);
      translated = translated.replace(
        /^(title:\s*)(.+)$/m,
        `${prefix}"${translatedTitle}"`
      );
    }

    const descMatch = frontmatter.match(/^(description:\s*)(.+)$/m);
    if (descMatch) {
      const prefix = descMatch[1];
      const text = descMatch[2].replace(/^["']|["']$/g, '');
      const translatedDesc = await this.translateText(text, langName);
      translated = translated.replace(
        /^(description:\s*)(.+)$/m,
        `${prefix}"${translatedDesc}"`
      );
    }

    return translated;
  }

  /**
   * 翻译单段文本
   */
  private async translateText(text: string, targetLang: string): Promise<string> {
    // 清理文本
    const cleanText = text.trim();
    if (!cleanText) return text;

    // 检查术语表
    for (const [term, translation] of this.terminology) {
      if (cleanText === term) return translation;
    }

    try {
      // 调用翻译器
      const config: Config = {
        sourcePath: this.config.inputDir,
        provider: this.config.provider,
        apiKey: this.config.apiKey,
        targetLanguages: [this.getLanguageCode(targetLang)],
        outputDir: this.config.outputDir,
        fileExtensions: ['md'],
        model: this.config.model,
      };

      const translator = new Translator(config);
      
      // 使用单条翻译
      const result = await translator.translateSingle(cleanText, this.getLanguageCode(targetLang));
      
      // 添加到术语表缓存
      this.terminology.set(cleanText, result);
      
      return result;
    } catch (error) {
      console.warn(`翻译失败: ${cleanText.slice(0, 50)}...`, error);
      return text;
    }
  }

  /**
   * 获取语言代码
   */
  private getLanguageCode(langName: string): string {
    const mapping: Record<string, string> = {
      'English': 'en',
      '中文': 'zh',
      'Español': 'es',
      'Français': 'fr',
      'Русский': 'ru',
    };
    return mapping[langName] || 'en';
  }

  /**
   * 添加术语
   */
  addTerminology(term: string, translation: string): void {
    this.terminology.set(term, translation);
  }
}
