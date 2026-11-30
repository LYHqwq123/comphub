import { describe, expect, it } from 'vitest';
import { resolveChatCompletionsUrl, stripHtmlToText } from '../aiSummarizer';

describe('aiSummarizer helpers', () => {
  it('normalizes OpenAI-compatible base URLs safely', () => {
    expect(resolveChatCompletionsUrl('https://api.deepseek.com/v1/')).toBe(
      'https://api.deepseek.com/v1/chat/completions',
    );
    expect(resolveChatCompletionsUrl('https://example.com/v1/chat/completions')).toBe(
      'https://example.com/v1/chat/completions',
    );
    expect(() => resolveChatCompletionsUrl('ftp://bad.host')).toThrow();
  });

  it('strips HTML tags and script blocks cleanly', () => {
    const clean = stripHtmlToText(
      '<div><h1>通知标题</h1><script>alert(1)</script><p>报名截止 2026-12-05。</p></div>',
    );
    expect(clean).toBe('通知标题 报名截止 2026-12-05。');
  });
});
