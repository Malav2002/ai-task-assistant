import { Ai } from '@cloudflare/ai';

export class AIHandler {
  private ai: Ai;

  constructor(ai: Ai) {
    this.ai = ai;
  }

  async testAI(): Promise<string> {
    try {
      const response = await this.ai.run('@cf/meta/llama-3.3-70b-instruct-fp8-fast', {
        messages: [
          {
            role: 'user',
            content: 'Say hello and confirm you are working as a task assistant!'
          }
        ],
        max_tokens: 100
      });

      return response.response || 'AI responded but no text received';
    } catch (error) {
      console.error('AI Error:', error);
      return `AI Error: ${error.message}`;
    }
  }
}
