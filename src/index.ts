// 主入口文件

import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import * as fs from 'fs-extra';
import * as path from 'path';

import { StringScanner } from './scanner';
import { Translator } from './translator';
import { I18nGenerator } from './generator';
import { MarkdownTranslator } from './markdown-translator';
import { Config, SUPPORTED_LANGUAGES, PROVIDER_CONFIGS } from './types';

const program = new Command();

program
  .name('i18n-tool')
  .description('GitHub 项目自动 i18n 工具 - 为开源项目添加多语言支持')
  .version('1.0.0');

program
  .command('scan')
  .description('扫描项目中的硬编码字符串')
  .option('-p, --path <path>', '项目路径', '.')
  .option('-e, --extensions <extensions>', '文件扩展名', 'js,jsx,ts,tsx,vue')
  .action(async (options) => {
    console.log(chalk.blue('🔍 开始扫描项目...'));
    
    const config: Config = {
      sourcePath: path.resolve(options.path),
      provider: 'openai',
      apiKey: '',
      targetLanguages: ['en', 'zh'],
      outputDir: './locales',
      fileExtensions: options.extensions.split(','),
    };

    const scanner = new StringScanner(config);
    const spinner = ora('扫描文件中...').start();
    
    try {
      const result = await scanner.scan();
      spinner.succeed(`扫描完成！找到 ${result.strings.length} 个可翻译字符串`);
      
      console.log(chalk.green('\n📊 统计信息:'));
      console.log(`  扫描文件数: ${result.stats.scannedFiles}`);
      console.log(`  发现字符串: ${result.stats.foundStrings}`);
      
      if (result.strings.length > 0) {
        console.log(chalk.yellow('\n📝 前 10 个发现的字符串:'));
        result.strings.slice(0, 10).forEach((s, i) => {
          console.log(`  ${i + 1}. "${s.text.slice(0, 50)}${s.text.length > 50 ? '...' : ''}" (${s.filePath.split('/').pop()}:${s.line})`);
        });
      }
    } catch (error) {
      spinner.fail('扫描失败');
      console.error(error);
      process.exit(1);
    }
  });

program
  .command('translate')
  .description('扫描并翻译项目中的字符串')
  .option('-p, --path <path>', '项目路径', '.')
  .option('-o, --output <output>', '输出目录', './locales')
  .option('-l, --languages <langs>', '目标语言 (逗号分隔)', 'en,zh,es,fr,ru')
  .option('--provider <provider>', '翻译提供商 (openai/anthropic/gemini)')
  .option('--api-key <key>', 'API Key')
  .option('--model <model>', '模型名称')
  .action(async (options) => {
    // 交互式配置
    const answers = await inquirer.prompt([
      {
        type: 'list',
        name: 'provider',
        message: '选择翻译提供商:',
        choices: [
          { name: 'OpenAI (GPT-4o-mini)', value: 'openai' },
          { name: 'Anthropic (Claude 3)', value: 'anthropic' },
          { name: 'Google Gemini', value: 'gemini' },
        ],
        when: !options.provider,
      },
      {
        type: 'password',
        name: 'apiKey',
        message: '输入 API Key (不会存储):',
        mask: '*',
        when: !options.apiKey,
      },
      {
        type: 'checkbox',
        name: 'languages',
        message: '选择目标语言:',
        choices: SUPPORTED_LANGUAGES.map(l => ({
          name: `${l.native} (${l.name})`,
          value: l.code,
          checked: ['en', 'zh'].includes(l.code),
        })),
        when: !options.languages,
      },
    ]);

    const config: Config = {
      sourcePath: path.resolve(options.path),
      provider: (options.provider || answers.provider) as Config['provider'],
      apiKey: options.apiKey || answers.apiKey,
      targetLanguages: (options.languages || answers.languages || 'en,zh').split(','),
      outputDir: path.resolve(options.output),
      fileExtensions: ['js', 'jsx', 'ts', 'tsx', 'vue'],
      model: options.model,
    };

    if (!config.apiKey) {
      console.error(chalk.red('❌ 错误: 必须提供 API Key'));
      process.exit(1);
    }

    console.log(chalk.blue('\n🚀 开始 i18n 流程...\n'));

    // Step 1: 扫描
    const scanner = new StringScanner(config);
    const scanSpinner = ora('1️⃣ 扫描项目文件...').start();
    
    let scanResult;
    try {
      scanResult = await scanner.scan();
      scanSpinner.succeed(`扫描完成！发现 ${scanResult.strings.length} 个可翻译字符串`);
    } catch (error) {
      scanSpinner.fail('扫描失败');
      console.error(error);
      process.exit(1);
    }

    if (scanResult.strings.length === 0) {
      console.log(chalk.yellow('⚠️  没有发现可翻译的字符串'));
      process.exit(0);
    }

    // Step 2: 验证 API Key
    const translator = new Translator(config);
    const validateSpinner = ora('2️⃣ 验证 API Key...').start();
    
    const isValid = await translator.validateApiKey();
    if (!isValid) {
      validateSpinner.fail('API Key 验证失败');
      console.error(chalk.red('❌ 请检查 API Key 是否正确'));
      process.exit(1);
    }
    validateSpinner.succeed('API Key 验证通过');

    // Step 3: 翻译
    const transSpinner = ora('3️⃣ 翻译字符串...').start();
    
    let translations;
    try {
      translations = await translator.translate(scanResult.strings);
      transSpinner.succeed(`翻译完成！共处理 ${translations.length} 条翻译`);
    } catch (error) {
      transSpinner.fail('翻译失败');
      console.error(error);
      process.exit(1);
    }

    // Step 4: 生成文件
    const genSpinner = ora('4️⃣ 生成 i18n 文件...').start();
    
    const generator = new I18nGenerator(config);
    try {
      await generator.generate(translations);
      const guidePath = await generator.generateMigrationGuide(translations);
      genSpinner.succeed('i18n 文件生成完成');
      
      console.log(chalk.green('\n✅ 全部完成！'));
      console.log(chalk.cyan(`\n📁 输出目录: ${config.outputDir}`));
      console.log(chalk.cyan(`📖 迁移指南: ${guidePath}`));
      
      console.log(chalk.blue('\n🌍 生成的语言包:'));
      config.targetLanguages.forEach(lang => {
        const langInfo = SUPPORTED_LANGUAGES.find(l => l.code === lang);
        console.log(`  - ${langInfo?.native} (${langInfo?.name})`);
      });
      
    } catch (error) {
      genSpinner.fail('生成失败');
      console.error(error);
      process.exit(1);
    }
  });

program
  .command('config')
  .description('显示配置信息')
  .action(() => {
    console.log(chalk.blue('⚙️  i18n-tool 配置信息\n'));
    
    console.log(chalk.yellow('支持的翻译提供商:'));
    Object.entries(PROVIDER_CONFIGS).forEach(([key, config]) => {
      console.log(`  ${key}: ${config.name} (默认模型: ${config.defaultModel})`);
    });
    
    console.log(chalk.yellow('\n支持的语言:'));
    SUPPORTED_LANGUAGES.forEach(lang => {
      console.log(`  ${lang.code}: ${lang.native} (${lang.name})`);
    });
    
    console.log(chalk.yellow('\n支持的文件类型:'));
    console.log('  JavaScript (.js)');
    console.log('  TypeScript (.ts)');
    console.log('  React JSX (.jsx)');
    console.log('  React TSX (.tsx)');
    console.log('  Vue Single File (.vue)');
    console.log('  Markdown (.md) [文档翻译模式]');
  });

program
  .command('docs')
  .description('翻译 Markdown 文档（用于纯文档型项目）')
  .option('-i, --input <input>', '输入目录（包含 Markdown 文件）', './docs')
  .option('-o, --output <output>', '输出目录', './docs-i18n')
  .option('-l, --languages <langs>', '目标语言 (逗号分隔)', 'en,zh,es,fr,ru')
  .option('--provider <provider>', '翻译提供商 (openai/anthropic/gemini)')
  .option('--api-key <key>', 'API Key')
  .option('--model <model>', '模型名称')
  .action(async (options) => {
    console.log(chalk.blue('\n📄 Markdown 文档翻译模式\n'));

    // 交互式配置
    const answers = await inquirer.prompt([
      {
        type: 'input',
        name: 'input',
        message: '输入文档目录:',
        default: options.input,
        when: options.input === './docs',
      },
      {
        type: 'list',
        name: 'provider',
        message: '选择翻译提供商:',
        choices: [
          { name: 'OpenAI (GPT-4o-mini)', value: 'openai' },
          { name: 'Anthropic (Claude 3)', value: 'anthropic' },
          { name: 'Google Gemini', value: 'gemini' },
        ],
        when: !options.provider,
      },
      {
        type: 'password',
        name: 'apiKey',
        message: '输入 API Key (不会存储):',
        mask: '*',
        when: !options.apiKey,
      },
      {
        type: 'checkbox',
        name: 'languages',
        message: '选择目标语言:',
        choices: SUPPORTED_LANGUAGES.map(l => ({
          name: `${l.native} (${l.name})`,
          value: l.code,
          checked: ['en', 'zh'].includes(l.code),
        })),
        when: !options.languages,
      },
    ]);

    const inputDir = path.resolve(answers.input || options.input);
    const outputDir = path.resolve(options.output);
    const languages = (options.languages || answers.languages || 'en,zh,es,fr,ru').split(',');
    const provider = options.provider || answers.provider || 'openai';
    const apiKey = options.apiKey || answers.apiKey;

    if (!apiKey) {
      console.error(chalk.red('❌ 错误: 必须提供 API Key'));
      process.exit(1);
    }

    // 检查输入目录
    if (!await fs.pathExists(inputDir)) {
      console.error(chalk.red(`❌ 错误: 输入目录不存在: ${inputDir}`));
      process.exit(1);
    }

    console.log(chalk.cyan(`📁 输入目录: ${inputDir}`));
    console.log(chalk.cyan(`📁 输出目录: ${outputDir}`));
    console.log(chalk.cyan(`🌍 目标语言: ${languages.join(', ')}`));
    console.log(chalk.cyan(`🤖 翻译提供商: ${provider}`));
    console.log('');

    const spinner = ora('初始化翻译引擎...').start();

    try {
      const mdTranslator = new MarkdownTranslator({
        inputDir,
        outputDir,
        targetLanguages: languages,
        apiKey,
        provider: provider as 'openai' | 'anthropic' | 'gemini',
        model: options.model,
      });

      spinner.succeed('翻译引擎就绪');
      
      await mdTranslator.translateDocs();

      console.log(chalk.green('\n✅ 文档翻译完成！'));
      console.log(chalk.cyan(`\n📁 输出目录: ${outputDir}`));
      console.log(chalk.blue('\n生成的语言包:'));
      languages.forEach((lang: string) => {
        const langInfo = SUPPORTED_LANGUAGES.find(l => l.code === lang);
        const langDir = lang === 'en' ? 'en' : lang;
        console.log(`  - ${langInfo?.native} (${langInfo?.name}) → ${path.join(outputDir, langDir)}`);
      });

    } catch (error) {
      spinner.fail('翻译失败');
      console.error(chalk.red('❌ 错误:'), error);
      process.exit(1);
    }
  });

// 执行命令
program.parse();

// 如果没有参数，显示帮助
if (process.argv.length === 2) {
  program.help();
}
