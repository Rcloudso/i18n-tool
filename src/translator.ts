// 翻译模块 - 支持多提供商 (OpenAI/Anthropic/Gemini)

import axios, { AxiosInstance } from 'axios';
import { 
  Config, 
  TranslatableString, 
  TranslationResult, 
  PROVIDER_CONFIGS,
  SUPPORTED_LANGUAGES 
} from './types';

export class Translator {
  private config: Config;
  private client: AxiosInstance;
  private providerConfig = PROVIDER_CONFIGS;

  constructor(config: Config) {
    this.config = config;
    this.client = axios.create({
      timeout: 60000,
    });
  }

  /**
   * 批量翻译字符串
   */
  async translate(strings: TranslatableString[]): Promise<TranslationResult[]> {
    const results: TranslationResult[] = [];
    const batchSize = 20; // 每批翻译数量

    // 按批次处理
    for (let i = 0; i < strings.length; i += batchSize) {
      const batch = strings.slice(i, i + batchSize);
      console.log(`🔄 翻译批次 ${Math.floor(i / batchSize) + 1}/${Math.ceil(strings.length / batchSize)}`);
      
      const batchResults = await this.translateBatch(batch);
      results.push(...batchResults);
    }

    return results;
  }

  /**
   * 批量翻译
   */
  private async translateBatch(strings: TranslatableString[]): Promise<TranslationResult[]> {
    const results: TranslationResult[] = [];

    for (const str of strings) {
      try {
        const translations: Record<string, string> = {};
        
        for (const lang of this.config.targetLanguages) {
          if (lang === 'en') {
            // 英文作为源语言，直接复制
            translations[lang] = str.text;
          } else {
            translations[lang] = await this.translateSingle(str.text, lang);
          }
        }

        results.push({
          key: str.id,
          source: str.text,
          translations,
        });
      } catch (error) {
        console.warn(`⚠️  翻译失败: ${str.text}`, error);
        // 添加空翻译防止中断
        results.push({
          key: str.id,
          source: str.text,
          translations: {},
        });
      }
    }

    return results;
  }

  /**
   * 单条翻译 (public for Markdown translator)
   */
  async translateSingle(text: string, targetLang: string): Promise<string> {
    const langName = SUPPORTED_LANGUAGES.find(l => l.code === targetLang)?.native || targetLang;
    
    switch (this.config.provider) {
      case 'openai':
        return this.translateOpenAI(text, langName);
      case 'anthropic':
        return this.translateAnthropic(text, langName);
      case 'gemini':
        return this.translateGemini(text, langName);
      default:
        throw new Error(`不支持的翻译提供商: ${this.config.provider}`);
    }
  }

  /**
   * OpenAI 翻译
   */
  private async translateOpenAI(text: string, targetLang: string): Promise<string> {
    const provider = this.providerConfig.openai;
    const model = this.config.model || provider.defaultModel;

    const response = await this.client.post(
      `${provider.baseUrl}/chat/completions`,
      {
        model,
        messages: [
          {
            role: 'system',
            content: `You are a professional translator. Translate the following text to ${targetLang}. ` +
                     `Keep the same tone and style. Only return the translation, no explanations.`,
          },
          {
            role: 'user',
            content: text,
          },
        ],
        max_tokens: provider.maxTokens,
        temperature: 0.3,
      },
      {
        headers: {
          'Authorization': `Bearer ${this.config.apiKey}`,
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data.choices[0].message.content.trim();
  }

  /**
   * Anthropic Claude 翻译
   */
  private async translateAnthropic(text: string, targetLang: string): Promise<string> {
    const provider = this.providerConfig.anthropic;
    const model = this.config.model || provider.defaultModel;

    const response = await this.client.post(
      `${provider.baseUrl}/messages`,
      {
        model,
        max_tokens: provider.maxTokens,
        messages: [
          {
            role: 'user',
            content: `Translate the following text to ${targetLang}. ` +
                     `Keep the same tone and style. Only return the translation, no explanations:\n\n${text}`,
          },
        ],
      },
      {
        headers: {
          'x-api-key': this.config.apiKey,
          'Content-Type': 'application/json',
          'anthropic-version': '2023-06-01',
        },
      }
    );

    return response.data.content[0].text.trim();
  }

  /**
   * Google Gemini 翻译
   */
  private async translateGemini(text: string, targetLang: string): Promise<string> {
    const provider = this.providerConfig.gemini;
    const model = this.config.model || provider.defaultModel;

    const response = await this.client.post(
      `${provider.baseUrl}/models/${model}:generateContent?key=${this.config.apiKey}`,
      {
        contents: [
          {
            parts: [
              {
                text: `Translate the following text to ${targetLang}. ` +
                      `Keep the same tone and style. Only return the translation, no explanations:\n\n${text}`,
              },
            ],
          },
        ],
        generationConfig: {
          maxOutputTokens: provider.maxTokens,
          temperature: 0.3,
        },
      },
      {
        headers: {
          'Content-Type': 'application/json',
        },
      }
    );

    return response.data.candidates[0].content.parts[0].text.trim();
  }

  /**
   * 验证 API Key 是否有效
   */
  async validateApiKey(): Promise<boolean> {
    try {
      await this.translateSingle('Hello', 'zh');
      return true;
    } catch (error) {
      return false;
    }
  }
}
