import type { AiConfig, AiProviderPresetId, CompetitionItem } from '../types/contract';
import { sanitizeHttpUrl } from '../utils/filters';
import { nativeGetText, nativePostJson } from './nativeBridge';
import { PROVINCIAL_DETAIL_ENDPOINT } from './provincialFetcher';

export interface AiPreset {
  id: AiProviderPresetId;
  label: string;
  baseUrl: string;
  defaultModel: string;
  hint: string;
}

export const AI_PRESETS: AiPreset[] = [
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    hint: '性价比极高，推荐日常总结使用',
  },
  {
    id: 'siliconflow',
    label: '硅基流动 SiliconFlow',
    baseUrl: 'https://api.siliconflow.cn/v1',
    defaultModel: 'Qwen/Qwen2.5-7B-Instruct',
    hint: '注册送额度，部分开源小模型免费',
  },
  {
    id: 'qwen',
    label: '通义千问 DashScope',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    hint: '阿里云百炼 OpenAI 兼容接口',
  },
  {
    id: 'zhipu',
    label: '智谱 BigModel',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    hint: 'glm-4-flash 通常具备免费或极低成本额度',
  },
  {
    id: 'kimi',
    label: 'Kimi Moonshot',
    baseUrl: 'https://api.moonshot.cn/v1',
    defaultModel: 'moonshot-v1-8k',
    hint: '长文本通知总结稳定',
  },
  {
    id: 'openai',
    label: 'OpenAI / 通用兼容',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    hint: '支持任何 OpenAI Chat Completions 兼容网关',
  },
  {
    id: 'custom',
    label: '自定义接口',
    baseUrl: '',
    defaultModel: '',
    hint: '填写自建中转站或本地模型地址（含端口）',
  },
];

export const DEFAULT_AI_CONFIG: AiConfig = {
  presetId: 'deepseek',
  baseUrl: 'https://api.deepseek.com/v1',
  apiKey: '',
  model: 'deepseek-chat',
  temperature: 0.2,
};

export function resolveChatCompletionsUrl(rawBase: string): string {
  const trimmed = rawBase.trim().replace(/\/+$/, '');
  if (!trimmed) throw new Error('请先在「App 设置」填写 API Base URL');
  if (!/^https?:\/\//i.test(trimmed)) {
    throw new Error('Base URL 必须以 http:// 或 https:// 开头');
  }
  if (/\/chat\/completions$/i.test(trimmed)) return trimmed;
  return `${trimmed}/chat/completions`;
}

export function stripHtmlToText(html: string): string {
  if (!html) return '';
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const el of doc.querySelectorAll('script, style, nav, header, footer, aside, noscript')) {
      el.remove();
    }
    const raw = (doc.body?.textContent ?? '').replace(/\s+/g, ' ').trim();
    return raw;
  }
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function extractSchoolNoticeText(html: string): string {
  if (typeof DOMParser !== 'undefined') {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const el of doc.querySelectorAll('script, style, nav, header, footer, noscript')) {
      el.remove();
    }
    const candidates = [
      doc.querySelector('.comp-detail, .detail-content, .content, .article-content, main, article'),
      doc.body,
    ].filter((el): el is Element => Boolean(el));
    for (const root of candidates) {
      const text = (root.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text.length >= 60) {
        return text;
      }
    }
  }
  return stripHtmlToText(html);
}

export interface DetailAttachment {
  label: string;
  url: string;
}

export interface CompetitionDetailContent {
  status: 'ok' | 'insufficient_text';
  title: string;
  host: string | null;
  undertakeName: string | null;
  coOrganizer: string | null;
  paragraphs: string[];
  attachments: DetailAttachment[];
  plainText: string;
  charCount: number;
}

const detailMemoryCache = new Map<string, CompetitionDetailContent>();

function resolveSafeAttachmentUrl(href: string, baseOrigin: string): string | null {
  const trimmed = href.trim();
  if (!trimmed || trimmed.startsWith('#') || /^javascript:/i.test(trimmed)) return null;
  try {
    const resolved = new URL(trimmed, baseOrigin).href;
    return sanitizeHttpUrl(resolved);
  } catch {
    return null;
  }
}

export function extractAttachmentsFromHtml(html: string, baseOrigin: string): DetailAttachment[] {
  if (!html || typeof DOMParser === 'undefined') return [];
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const seen = new Set<string>();
  const list: DetailAttachment[] = [];
  for (const anchor of Array.from(doc.querySelectorAll('a[href]'))) {
    const href = anchor.getAttribute('href') ?? '';
    const safeUrl = resolveSafeAttachmentUrl(href, baseOrigin);
    if (!safeUrl || seen.has(safeUrl)) continue;
    const text = (anchor.textContent ?? '').replace(/\s+/g, ' ').trim();
    const looksLikeAttachment =
      /\.(pdf|docx?|xlsx?|pptx?|zip|rar|7z)(\?|$)/i.test(safeUrl) ||
      /附件|下载|方案|通知|模板|指南|报名表/.test(text);
    if (!looksLikeAttachment) continue;
    seen.add(safeUrl);
    list.push({
      label: text || safeUrl.split('/').pop() || '下载附件',
      url: safeUrl,
    });
  }
  return list.slice(0, 12);
}

export function extractParagraphsFromHtml(html: string, isSchoolPage = false): string[] {
  if (!html) return [];
  if (typeof DOMParser === 'undefined') {
    const plain = stripHtmlToText(html);
    return plain ? [plain] : [];
  }
  const doc = new DOMParser().parseFromString(html, 'text/html');
  for (const el of doc.querySelectorAll('script, style, nav, header, footer, aside, noscript')) {
    el.remove();
  }
  let root: Element | null = doc.body;
  if (isSchoolPage) {
    root =
      doc.querySelector('.comp-detail, .detail-content, .content, .article-content, main, article') ??
      doc.body;
  }
  if (!root) return [];

  const blocks: string[] = [];
  const seen = new Set<string>();
  const nodes = root.querySelectorAll('h1, h2, h3, h4, p, li, tr');
  for (const node of Array.from(nodes)) {
    if (node.querySelector('p, div, li, tr') && node.tagName.toLowerCase() === 'div') continue;
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || seen.has(text)) continue;
    seen.add(text);
    blocks.push(text);
  }
  if (blocks.length > 0) return blocks;
  const fallback = (root.textContent ?? '').replace(/\s+/g, ' ').trim();
  return fallback ? [fallback] : [];
}

export async function fetchCompetitionDetailReadable(
  item: CompetitionItem,
  forceRefresh = false,
): Promise<CompetitionDetailContent> {
  if (!forceRefresh) {
    const cached = detailMemoryCache.get(item.id);
    if (cached) return cached;
  }

  if (item.sourceId === 'liaoning_provincial' && item.id.startsWith('provincial:')) {
    const rawId = item.id.slice('provincial:'.length);
    const url = `${PROVINCIAL_DETAIL_ENDPOINT}?${new URLSearchParams({ id: rawId }).toString()}`;
    const res = await nativeGetText(url, { timeoutMs: 15_000 });
    if (res.status < 200 || res.status >= 300) {
      throw new Error(`省赛详情接口返回 HTTP ${res.status}`);
    }
    const parsed = JSON.parse(res.text) as {
      success?: boolean;
      result?: {
        name?: string;
        synopsis?: string;
        host?: string;
        coOrganizer?: string;
        undertakeName?: string;
        detail?: string;
      };
    };
    const r = parsed.result;
    if (!parsed.success || !r) {
      throw new Error('省赛详情接口未返回正文数据');
    }
    const detailHtml = r.detail ?? '';
    const rawParagraphs = extractParagraphsFromHtml(detailHtml, false);
    const synopsisText = r.synopsis ? stripHtmlToText(r.synopsis) : '';
    const paragraphs =
      synopsisText &&
      synopsisText !== (r.name || item.title) &&
      !rawParagraphs[0]?.includes(synopsisText)
        ? [`赛事简介：${synopsisText}`, ...rawParagraphs]
        : rawParagraphs;
    const detailPlain = paragraphs.join('\n\n') || stripHtmlToText(detailHtml) || synopsisText;
    const attachments = extractAttachmentsFromHtml(detailHtml, 'https://cxcy.upln.cn/');
    const metaLines = [
      `赛事名称：${r.name || item.title}`,
      r.host ? `主办单位：${r.host}` : null,
      r.undertakeName ? `承办单位：${r.undertakeName}` : null,
      r.coOrganizer ? `协办单位：${r.coOrganizer}` : null,
      item.scheduleText,
      r.synopsis && r.synopsis !== r.name ? `简介：${stripHtmlToText(r.synopsis)}` : null,
    ]
      .filter(Boolean)
      .join('\n');

    const result: CompetitionDetailContent = {
      status: detailPlain.length < 50 ? 'insufficient_text' : 'ok',
      title: r.name || item.title,
      host: r.host || item.organizer || null,
      undertakeName: r.undertakeName || null,
      coOrganizer: r.coOrganizer || null,
      paragraphs,
      attachments,
      plainText: `${metaLines}\n\n通知正文：\n${detailPlain}`.trim(),
      charCount: detailPlain.length,
    };
    detailMemoryCache.set(item.id, result);
    return result;
  }

  const res = await nativeGetText(item.url, { timeoutMs: 15_000 });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`通知网页返回 HTTP ${res.status}`);
  }
  const paragraphs = extractParagraphsFromHtml(res.text, true);
  const plain = paragraphs.join('\n\n') || extractSchoolNoticeText(res.text);
  const attachments = extractAttachmentsFromHtml(res.text, item.url);
  const headerLines = [
    `赛事名称：${item.title}`,
    `来源：${item.sourceName}`,
    item.organizer ? `主办方：${item.organizer}` : null,
    item.registrationDeadline
      ? `报名截止：${item.registrationDeadlineRaw || item.registrationDeadline}`
      : null,
    item.scheduleText,
  ]
    .filter(Boolean)
    .join('\n');

  const result: CompetitionDetailContent = {
    status: plain.length < 50 ? 'insufficient_text' : 'ok',
    title: item.title,
    host: item.organizer,
    undertakeName: null,
    coOrganizer: null,
    paragraphs,
    attachments,
    plainText: `${headerLines}\n\n网页正文：\n${plain}`.trim(),
    charCount: plain.length,
  };
  detailMemoryCache.set(item.id, result);
  return result;
}

export interface DetailFetchResult {
  status: 'ok' | 'insufficient_text';
  text: string;
  charCount: number;
}

export async function fetchCompetitionDetailText(item: CompetitionItem): Promise<DetailFetchResult> {
  const readable = await fetchCompetitionDetailReadable(item);
  return {
    status: readable.status,
    text: readable.status === 'ok' ? readable.plainText.slice(0, 9000) : readable.plainText,
    charCount: readable.charCount,
  };
}

function mapAiHttpError(status: number, body: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(body) as { error?: { message?: string }; message?: string };
    detail = parsed.error?.message || parsed.message || '';
  } catch {
    detail = body.slice(0, 140);
  }
  if (status === 401 || status === 403) {
    return `API Key 无效或无权限（HTTP ${status}）${detail ? `：${detail}` : ''}`;
  }
  if (status === 404) {
    return `接口路径或模型名不存在（HTTP 404），请核对 Base URL 与模型名${detail ? `：${detail}` : ''}`;
  }
  if (status === 429) {
    return `请求过于频繁或额度已耗尽（HTTP 429）${detail ? `：${detail}` : ''}`;
  }
  return `AI 接口返回异常（HTTP ${status}）${detail ? `：${detail}` : ''}`;
}

export async function summarizeWithAi(
  config: AiConfig,
  sourceText: string,
  contextTitle: string,
  mode: 'single' | 'dual' = 'single',
): Promise<string> {
  if (!config.apiKey.trim()) {
    throw new Error('请先在「我的 → App 设置」中填写 API Key');
  }
  if (!config.model.trim()) {
    throw new Error('请先填写模型名称（例如 deepseek-chat）');
  }
  const endpoint = resolveChatCompletionsUrl(config.baseUrl);

  const systemPrompt =
    mode === 'dual'
      ? [
          '你是高校学科竞赛助手，擅长对照校赛与省赛通知，帮学生快速把握规则差异并防漏报。',
          '严格只依据用户提供的正文提取信息；原文未提及的内容一律明确写「原文未提及」，严禁编造日期、金额或名额。',
          '请输出精炼中文 Markdown，固定包含以下 5 个小节：',
          '### 1. 一句话看懂',
          '### 2. 参赛与组队要求',
          '### 3. 校省关键时间对比',
          '### 4. 比什么 / 交什么材料',
          '### 5. 双报衔接与避坑提示',
        ].join('\n')
      : [
          '你是高校学科竞赛助手，擅长把冗长的赛事通知浓缩为清晰易读的参赛指南。',
          '严格只依据用户提供的正文提取信息；原文未提及的内容一律明确写「原文未提及」，严禁编造日期、奖金或名额。',
          '请输出精炼中文 Markdown，固定包含以下 5 个小节：',
          '### 1. 一句话看懂',
          '### 2. 参赛对象与组队要求',
          '### 3. 关键时间节点',
          '### 4. 竞赛内容与提交材料',
          '### 5. 报名入口与注意事项',
        ].join('\n');

  const res = await nativePostJson(
    endpoint,
    {
      model: config.model.trim(),
      temperature: Number.isFinite(config.temperature) ? config.temperature : 0.2,
      messages: [
        { role: 'system', content: systemPrompt },
        {
          role: 'user',
          content: `目标赛事：${contextTitle}\n\n以下是抓取到的官方信息正文，请按要求总结：\n\n${sourceText.slice(0, 9500)}`,
        },
      ],
    },
    {
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    60_000,
  );

  if (res.status < 200 || res.status >= 300) {
    throw new Error(mapAiHttpError(res.status, res.text));
  }

  let data: { choices?: { message?: { content?: string } }[] };
  try {
    data = JSON.parse(res.text) as { choices?: { message?: { content?: string } }[] };
  } catch {
    throw new Error('AI 接口返回了非 JSON 格式内容，请检查 Base URL 是否正确');
  }
  const content = data.choices?.[0]?.message?.content?.trim();
  if (!content) {
    throw new Error('AI 返回内容为空，请更换模型或稍后重试');
  }
  return content;
}

export async function testAiConnection(config: AiConfig): Promise<string> {
  if (!config.apiKey.trim()) throw new Error('请先输入 API Key');
  if (!config.model.trim()) throw new Error('请先输入模型名称');
  const endpoint = resolveChatCompletionsUrl(config.baseUrl);
  const res = await nativePostJson(
    endpoint,
    {
      model: config.model.trim(),
      temperature: 0,
      max_tokens: 24,
      messages: [{ role: 'user', content: '请只回复：连接成功' }],
    },
    {
      Authorization: `Bearer ${config.apiKey.trim()}`,
    },
    20_000,
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(mapAiHttpError(res.status, res.text));
  }
  const parsed = JSON.parse(res.text) as { choices?: { message?: { content?: string } }[] };
  return parsed.choices?.[0]?.message?.content?.trim() || '连接成功';
}
