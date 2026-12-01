import type { AdminSyncConfig, CompetitionItem } from '../types/contract';
import { shanghaiNowIso } from './dateParser';
import { sha256Hex } from './devAuth';
import { base64ToUtf8, nativeGetText, nativePutJson, utf8ToBase64 } from './nativeBridge';

export const SNAPSHOT_REPO_PATH = 'comp-web/data/provincial_snapshot.json';

export interface PublicProvincialRow {
  id: string;
  title: string;
  url: string;
  sourceId: 'liaoning_provincial';
  sourceName: string;
  sourceCategory: 'provincial';
  organizer: string | null;
  year: number | null;
  status: CompetitionItem['status'];
  registrationDeadline: string | null;
  registrationDeadlineRaw: string | null;
  startDate: string | null;
  endDate: string | null;
  scheduleText: string | null;
}

export interface ProvincialSnapshotDocument {
  schemaVersion: '1.0';
  sourceId: 'liaoning_provincial';
  fetchedAt: string;
  count: number;
  contentHash: string;
  competitions: PublicProvincialRow[];
}

export function buildPublicProvincialSnapshot(
  competitions: CompetitionItem[],
  fetchedAt = shanghaiNowIso(),
): ProvincialSnapshotDocument {
  const rows: PublicProvincialRow[] = competitions
    .filter(
      (c) =>
        c.sourceId === 'liaoning_provincial' &&
        c.id.startsWith('provincial:') &&
        c.url.startsWith('https://cxcy.upln.cn/'),
    )
    .map((c) => ({
      id: c.id,
      title: c.title,
      url: c.url,
      sourceId: 'liaoning_provincial' as const,
      sourceName: '辽宁省大创竞赛平台',
      sourceCategory: 'provincial' as const,
      organizer: c.organizer ?? null,
      year: c.year ?? null,
      status: c.status,
      registrationDeadline: c.registrationDeadline ?? null,
      registrationDeadlineRaw: c.registrationDeadlineRaw ?? null,
      startDate: c.startDate ?? null,
      endDate: c.endDate ?? null,
      scheduleText: c.scheduleText ?? null,
    }))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));

  const contentHash = sha256Hex(JSON.stringify(rows));

  return {
    schemaVersion: '1.0',
    sourceId: 'liaoning_provincial',
    fetchedAt,
    count: rows.length,
    contentHash,
    competitions: rows,
  };
}

export interface PushProvincialResult {
  pushed: boolean;
  skippedUnchanged: boolean;
  count: number;
  contentHash: string;
  commitUrl: string | null;
  fetchedAt: string;
}

function mapGitHubError(status: number, body: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(body) as { message?: string };
    detail = parsed.message || '';
  } catch {
    detail = body.slice(0, 120);
  }
  if (status === 401) {
    return `GitHub Token 无效或已过期（HTTP 401）${detail ? `：${detail}` : ''}`;
  }
  if (status === 403) {
    return `GitHub Token 权限不足（HTTP 403），需具有 Contents: Read & Write 权限${detail ? `：${detail}` : ''}`;
  }
  if (status === 404) {
    return `仓库或路径不存在（HTTP 404），请检查仓库名与分支设置`;
  }
  if (status === 409) {
    return `远端文件发生并发更新冲突（HTTP 409），请重试`;
  }
  return `GitHub API 请求失败（HTTP ${status}）${detail ? `：${detail}` : ''}`;
}

export async function pushProvincialSnapshotToGitHub(
  config: AdminSyncConfig,
  competitions: CompetitionItem[],
  options?: { force?: boolean; fetchedAt?: string },
): Promise<PushProvincialResult> {
  const repo = config.repo.trim();
  const branch = config.branch.trim() || 'main';
  const token = config.githubToken.trim();
  const apiBase = (config.apiBaseUrl.trim() || 'https://api.github.com').replace(/\/+$/, '');

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new Error('仓库格式无效，应为 owner/repo（如 LYHqwq123/comphub）');
  }
  if (!token) {
    throw new Error('请先填写具有仓库写入权限的 GitHub Token (PAT)');
  }

  const snapshot = buildPublicProvincialSnapshot(competitions, options?.fetchedAt);
  if (snapshot.count === 0) {
    throw new Error('当前没有可回传的省赛公开数据，请先在手机端刷新省赛');
  }

  const fileEndpoint = `${apiBase}/repos/${repo}/contents/${SNAPSHOT_REPO_PATH}`;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };

  let existingSha: string | undefined;
  let existingHash: string | undefined;

  const getRes = await nativeGetText(
    `${fileEndpoint}?ref=${encodeURIComponent(branch)}`,
    { timeoutMs: 15_000, headers },
  );

  if (getRes.status === 200) {
    try {
      const meta = JSON.parse(getRes.text) as { sha?: string; content?: string };
      existingSha = meta.sha;
      if (meta.content) {
        const decoded = JSON.parse(base64ToUtf8(meta.content)) as Partial<ProvincialSnapshotDocument>;
        if (typeof decoded.contentHash === 'string') {
          existingHash = decoded.contentHash;
        }
      }
    } catch {
      // Proceed even if previous content cannot be decoded
    }
  } else if (getRes.status !== 404) {
    throw new Error(mapGitHubError(getRes.status, getRes.text));
  }

  if (!options?.force && existingHash && existingHash === snapshot.contentHash) {
    return {
      pushed: false,
      skippedUnchanged: true,
      count: snapshot.count,
      contentHash: snapshot.contentHash,
      commitUrl: config.lastCommitUrl,
      fetchedAt: snapshot.fetchedAt,
    };
  }

  const contentJson = JSON.stringify(snapshot, null, 2) + '\n';
  const putBody: Record<string, unknown> = {
    message: `chore(data): sync ${snapshot.count} provincial competitions from mobile`,
    content: utf8ToBase64(contentJson),
    branch,
  };
  if (existingSha) {
    putBody.sha = existingSha;
  }

  const putRes = await nativePutJson(fileEndpoint, putBody, headers, 30_000);
  if (putRes.status < 200 || putRes.status >= 300) {
    throw new Error(mapGitHubError(putRes.status, putRes.text));
  }

  let commitUrl: string | null = null;
  try {
    const respData = JSON.parse(putRes.text) as { commit?: { html_url?: string } };
    commitUrl = respData.commit?.html_url ?? null;
  } catch {
    // Ignore optional commit URL parsing
  }

  return {
    pushed: true,
    skippedUnchanged: false,
    count: snapshot.count,
    contentHash: snapshot.contentHash,
    commitUrl,
    fetchedAt: snapshot.fetchedAt,
  };
}
