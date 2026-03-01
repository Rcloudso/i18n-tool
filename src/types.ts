// 类型定义文件

export interface Config {
  sourcePath: string;
  provider: 'openai' | 'anthropic' | 'gemini';
  apiKey: string;
  model?: string;
  targetLanguages: string[];
  outputDir: string;
  fileExtensions: string[];
}

export interface TranslatableString {
  id: string;
  text: string;
  context?: string;
  filePath: string;
  line: number;
  column: number;
  type: 'jsx' | 'js' | 'ts' | 'tsx' | 'vue';
}

export interface TranslationResult {
  key: string;
  source: string;
  translations: Record<string, string>;
}

export interface ScanResult {
  strings: TranslatableString[];
  stats: {
    totalFiles: number;
    scannedFiles: number;
    foundStrings: number;
  };
}

export interface ProviderConfig {
  name: string;
  baseUrl: string;
  defaultModel: string;
  maxTokens: number;
}

export const SUPPORTED_LANGUAGES = [
  { code: 'en', name: 'English', native: 'English' },
  { code: 'zh', name: 'Chinese', native: '中文' },
  { code: 'es', name: 'Spanish', native: 'Español' },
  { code: 'fr', name: 'French', native: 'Français' },
  { code: 'ru', name: 'Russian', native: 'Русский' },
] as const;

export const PROVIDER_CONFIGS: Record<string, ProviderConfig> = {
  openai: {
    name: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    maxTokens: 4000,
  },
  anthropic: {
    name: 'Anthropic',
    baseUrl: 'https://api.anthropic.com/v1',
    defaultModel: 'claude-3-haiku-20240307',
    maxTokens: 4000,
  },
  gemini: {
    name: 'Google Gemini',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
    defaultModel: 'gemini-1.5-flash',
    maxTokens: 4000,
  },
};
