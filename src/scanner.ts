// AST 扫描模块 - 识别硬编码字符串

import { parse } from '@babel/parser';
import traverse from '@babel/traverse';
import * as t from '@babel/types';
import * as fs from 'fs-extra';
import * as path from 'path';
import { glob } from 'glob';
import { TranslatableString, ScanResult, Config } from './types';

export class StringScanner {
  private config: Config;

  constructor(config: Config) {
    this.config = config;
  }

  /**
   * 扫描整个项目
   */
  async scan(): Promise<ScanResult> {
    const strings: TranslatableString[] = [];
    const files = await this.getSourceFiles();
    
    for (const filePath of files) {
      try {
        const fileStrings = await this.scanFile(filePath);
        strings.push(...fileStrings);
      } catch (error) {
        console.warn(`⚠️  扫描文件失败: ${filePath}`, error);
      }
    }

    return {
      strings,
      stats: {
        totalFiles: files.length,
        scannedFiles: files.length,
        foundStrings: strings.length,
      },
    };
  }

  /**
   * 获取源代码文件列表
   */
  private async getSourceFiles(): Promise<string[]> {
    const patterns = this.config.fileExtensions.map(ext => 
      `${this.config.sourcePath}/**/*.${ext}`
    );
    
    const files: string[] = [];
    for (const pattern of patterns) {
      const matches = await glob(pattern, { 
        ignore: ['**/node_modules/**', '**/dist/**', '**/build/**'] 
      });
      files.push(...matches);
    }
    
    return [...new Set(files)];
  }

  /**
   * 扫描单个文件
   */
  private async scanFile(filePath: string): Promise<TranslatableString[]> {
    const content = await fs.readFile(filePath, 'utf-8');
    const ext = path.extname(filePath).slice(1);
    
    const strings: TranslatableString[] = [];

    try {
      const ast = this.parseCode(content, ext);
      
      traverse(ast, {
        // JSXText: JSX 中的文本
        JSXText: (nodePath) => {
          const text = nodePath.node.value.trim();
          if (this.isTranslatable(text)) {
            strings.push({
              id: this.generateId(text, filePath),
              text,
              filePath,
              line: nodePath.node.loc?.start.line || 0,
              column: nodePath.node.loc?.start.column || 0,
              type: this.getFileType(ext),
              context: this.extractContext(nodePath),
            });
          }
        },
        
        // StringLiteral: 字符串字面量
        StringLiteral: (nodePath) => {
          const text = nodePath.node.value;
          
          // 跳过 import/require 语句
          if (this.isImportOrRequire(nodePath)) return;
          
          // 跳过对象 key
          if (t.isObjectProperty(nodePath.parent) && nodePath.parent.key === nodePath.node) return;
          
          if (this.isTranslatable(text)) {
            strings.push({
              id: this.generateId(text, filePath),
              text,
              filePath,
              line: nodePath.node.loc?.start.line || 0,
              column: nodePath.node.loc?.start.column || 0,
              type: this.getFileType(ext),
              context: this.extractContext(nodePath),
            });
          }
        },
        
        // TemplateLiteral: 模板字符串
        TemplateLiteral: (nodePath) => {
          const { quasis } = nodePath.node;
          for (const quasi of quasis) {
            const text = quasi.value.cooked?.trim() || '';
            if (this.isTranslatable(text) && text.length > 3) {
              strings.push({
                id: this.generateId(text, filePath),
                text,
                filePath,
                line: quasi.loc?.start.line || 0,
                column: quasi.loc?.start.column || 0,
                type: this.getFileType(ext),
                context: 'template-literal',
              });
            }
          }
        },
      });
    } catch (error) {
      console.warn(`⚠️  解析失败: ${filePath}`, error);
    }

    return strings;
  }

  /**
   * 解析代码为 AST
   */
  private parseCode(content: string, ext: string): t.File {
    const plugins: any[] = ['jsx', 'typescript', 'decorators-legacy', 'classProperties'];
    
    if (ext === 'vue') {
      // Vue 单文件组件处理 - 提取 script 部分
      const scriptMatch = content.match(/<script[^>]*>([\s\S]*?)<\/script>/);
      if (scriptMatch) {
        content = scriptMatch[1];
      }
    }

    return parse(content, {
      sourceType: 'module',
      plugins,
      errorRecovery: true,
    });
  }

  /**
   * 判断文本是否可翻译
   */
  private isTranslatable(text: string): boolean {
    if (!text || text.length < 2) return false;
    if (/^\d+$/.test(text)) return false; // 纯数字
    if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(text) && text.length < 20) return false; // 变量名
    if (text.startsWith('http')) return false; // URL
    if (/^[_\-#\.@\/\\]+$/.test(text)) return false; // 纯符号
    if (text.includes('data:image')) return false; // Base64 图片
    return /[\u4e00-\u9fa5a-zA-Z]/.test(text); // 包含中文或英文字母
  }

  /**
   * 判断是否是 import/require 语句
   */
  private isImportOrRequire(nodePath: any): boolean {
    const parent = nodePath.parent;
    return (
      t.isImportDeclaration(parent) ||
      t.isCallExpression(parent) && 
      t.isIdentifier(parent.callee) && 
      parent.callee.name === 'require'
    );
  }

  /**
   * 提取上下文信息
   */
  private extractContext(nodePath: any): string | undefined {
    // 尝试提取 JSX 标签名作为上下文
    if (t.isJSXElement(nodePath.parent)) {
      const element = nodePath.parent.openingElement;
      if (t.isJSXIdentifier(element.name)) {
        return `jsx-${element.name.name}`;
      }
    }
    
    // 尝试提取函数名
    let current = nodePath;
    while (current) {
      if (t.isFunctionDeclaration(current.node) && current.node.id) {
        return `func-${current.node.id.name}`;
      }
      if ((current.node as any).type === 'MethodDefinition' && t.isIdentifier((current.node as any).key)) {
        return `method-${((current.node as any).key as any).name}`;
      }
      current = current.parentPath;
    }
    
    return undefined;
  }

  /**
   * 生成唯一 ID
   */
  private generateId(text: string, filePath: string): string {
    const normalized = text
      .toLowerCase()
      .replace(/[^\w\s]/g, '')
      .replace(/\s+/g, '_')
      .slice(0, 30);
    
    const hash = Buffer.from(text + filePath).toString('base64').slice(0, 8);
    return `${normalized}_${hash}`;
  }

  /**
   * 获取文件类型
   */
  private getFileType(ext: string): TranslatableString['type'] {
    switch (ext) {
      case 'jsx': return 'jsx';
      case 'tsx': return 'tsx';
      case 'vue': return 'vue';
      case 'ts': return 'ts';
      default: return 'js';
    }
  }
}
