const CATEGORIES = ['续写', '补遗', '勘误', '校订', '其他'];
const ALLOWED_EXTS = ['txt', 'md', 'doc', 'docx', 'pdf', 'png', 'jpg', 'jpeg', 'webp', 'gif'];
const MAX_FILES = 5;
const MAX_SINGLE = 5 * 1024 * 1024;
const MAX_TOTAL = 8 * 1024 * 1024;
const MAX_MESSAGE = 50000;
const MAX_SIGNATURE = 60;

function allowedOrigins(env) {
  return (env.ALLOWED_ORIGINS || 'https://wooohaaa.github.io')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

function corsHeaders(env, origin) {
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
  if (origin && allowedOrigins(env).includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function jsonResponse(data, status, headers) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...headers,
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store'
    }
  });
}

function extensionOf(name) {
  const i = name.lastIndexOf('.');
  return i > 0 ? name.slice(i + 1).toLowerCase() : '';
}

function sanitizeName(name) {
  let base = String(name || '').split(/[\\/]/).pop() || '';
  base = base.replace(/[\u0000-\u001f\u007f]/g, '').replace(/[\\/:*?"<>|()]/g, '_').trim();
  if (!base) base = '附件';
  if (base.length > 80) {
    const ext = extensionOf(base);
    base = base.slice(0, 76) + (ext ? '.' + ext : '');
  }
  return base;
}

function beijingNow() {
  const iso = new Date(Date.now() + 8 * 3600 * 1000).toISOString();
  return {
    date: iso.slice(0, 10),
    stamp: iso.slice(0, 19).replace(/[-:T]/g, '')
  };
}

function formatSize(bytes) {
  if (bytes < 1024) return bytes + ' B';
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
  return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
}

async function ghFetch(env, method, path, body) {
  const repo = env.GITHUB_REPO || 'Wooohaaa/hushanpress';
  return fetch(`https://api.github.com/repos/${repo}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/json',
      'User-Agent': 'hushanpress-submit-worker',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    body: body === undefined ? undefined : JSON.stringify(body)
  });
}

async function ensureSubmissionsRelease(env) {
  const tag = env.SUBMISSIONS_TAG || 'submissions';
  const res = await ghFetch(env, 'GET', `/releases/tags/${encodeURIComponent(tag)}`);
  if (res.ok) {
    const data = await res.json();
    return { id: data.id, tag };
  }
  if (res.status !== 404) throw new Error('读取投稿附件发布失败：' + res.status);

  const create = await ghFetch(env, 'POST', '/releases', {
    tag_name: tag,
    name: '投稿附件',
    body: '《采石春秋》网站投稿表单所上传的附件，按投稿自动归档于此。',
    prerelease: true,
    draft: false
  });
  if (create.ok) {
    const data = await create.json();
    return { id: data.id, tag };
  }
  if (create.status === 422) {
    const again = await ghFetch(env, 'GET', `/releases/tags/${encodeURIComponent(tag)}`);
    if (again.ok) {
      const data = await again.json();
      return { id: data.id, tag };
    }
  }
  throw new Error('创建投稿附件发布失败：' + create.status);
}

async function uploadAsset(env, release, file, assetName, displayName) {
  const repo = env.GITHUB_REPO || 'Wooohaaa/hushanpress';
  const url = `https://uploads.github.com/repos/${repo}/releases/${release.id}/assets?name=${encodeURIComponent(assetName)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.GITHUB_TOKEN}`,
      Accept: 'application/vnd.github+json',
      'Content-Type': 'application/octet-stream',
      'User-Agent': 'hushanpress-submit-worker',
      'X-GitHub-Api-Version': '2022-11-28'
    },
    body: await file.arrayBuffer()
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error('上传附件失败：' + res.status + ' ' + detail);
  }
  const data = await res.json();
  return { name: displayName, url: data.browser_download_url, size: data.size };
}

function buildIssueBody({ signature, category, message, uploads }) {
  const lines = [];
  lines.push('> 此投稿由《采石春秋》网站投稿表单自动提交。');
  lines.push('');
  lines.push('## 署名');
  lines.push('');
  lines.push(signature || '（未署名）');
  lines.push('');
  lines.push('## 类别');
  lines.push('');
  lines.push(category);
  lines.push('');
  lines.push('## 正文 / 说明');
  lines.push('');
  lines.push(message || '（无正文，见附件）');
  lines.push('');
  lines.push('## 附件');
  lines.push('');
  if (!uploads.length) {
    lines.push('（无）');
  } else {
    for (const f of uploads) {
      lines.push(`- [${f.name}](${f.url}) · ${formatSize(f.size)}`);
    }
    lines.push('');
    lines.push('附件存于 Releases 的「投稿附件」中，可于帖子内直接下载。');
  }
  return lines.join('\n');
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const headers = corsHeaders(env, origin);
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      if (origin && !allowedOrigins(env).includes(origin)) {
        return new Response(null, { status: 403, headers });
      }
      return new Response(null, { status: 204, headers });
    }

    if (url.pathname !== '/submit' && url.pathname !== '/') {
      return jsonResponse({ ok: false, error: '未知接口。' }, 404, headers);
    }

    if (request.method !== 'POST') {
      return jsonResponse({ ok: false, error: '仅接受 POST 请求。' }, 405, headers);
    }

    if (!origin || !allowedOrigins(env).includes(origin)) {
      return jsonResponse({ ok: false, error: '来源不被允许。' }, 403, headers);
    }

    if (!env.GITHUB_TOKEN) {
      return jsonResponse({ ok: false, error: '投稿服务尚未配置令牌，请联系编者。' }, 500, headers);
    }

    let form;
    try {
      form = await request.formData();
    } catch (err) {
      return jsonResponse({ ok: false, error: '投稿格式有误，请刷新页面后重试。' }, 400, headers);
    }

    const honeypot = String(form.get('website') || '').trim();
    if (honeypot) {
      return jsonResponse({ ok: true, url: '', files: 0 }, 200, headers);
    }

    const signature = String(form.get('signature') || '').trim();
    if (signature.length > MAX_SIGNATURE) {
      return jsonResponse({ ok: false, error: '署名过长（最多 60 字）。' }, 400, headers);
    }

    let category = String(form.get('category') || '').trim();
    if (!CATEGORIES.includes(category)) category = '其他';

    const message = String(form.get('message') || '').trim();
    if (message.length > MAX_MESSAGE) {
      return jsonResponse({ ok: false, error: '正文过长（最多 5 万字）。' }, 400, headers);
    }

    const files = form.getAll('files').filter((f) => f && typeof f !== 'string');
    if (files.length > MAX_FILES) {
      return jsonResponse({ ok: false, error: '附件最多 5 个。' }, 400, headers);
    }

    const accepted = [];
    let total = 0;
    for (const f of files) {
      if (!f.name || f.size === 0) continue;
      const ext = extensionOf(f.name);
      if (!ALLOWED_EXTS.includes(ext)) {
        return jsonResponse({ ok: false, error: `不支持的文件类型：${f.name}（仅支持 txt、md、doc/docx、pdf、图片）。` }, 400, headers);
      }
      if (f.size > MAX_SINGLE) {
        return jsonResponse({ ok: false, error: `文件「${f.name}」超过 5 MB。` }, 400, headers);
      }
      total += f.size;
      if (total > MAX_TOTAL) {
        return jsonResponse({ ok: false, error: '附件合计超过 8 MB。' }, 400, headers);
      }
      accepted.push(f);
    }

    if (!message && accepted.length === 0) {
      return jsonResponse({ ok: false, error: '请填写投稿文字，或至少添加一个附件。' }, 400, headers);
    }

    try {
      const { stamp } = beijingNow();
      const id = `${stamp}-${Math.random().toString(36).slice(2, 6)}`;
      const uploads = [];

      if (accepted.length) {
        const release = await ensureSubmissionsRelease(env);
        for (let i = 0; i < accepted.length; i++) {
          const displayName = sanitizeName(accepted[i].name);
          const assetName = `${id}-${i + 1}-${displayName.replace(/\s+/g, '_')}`;
          uploads.push(await uploadAsset(env, release, accepted[i], assetName, displayName));
        }
      }

      const body = buildIssueBody({ signature, category, message, uploads });
      const issueRes = await ghFetch(env, 'POST', '/issues', {
        title: `投稿：${category} · ${signature || '未署名'}`,
        body
      });

      if (!issueRes.ok) {
        const detail = await issueRes.text().catch(() => '');
        console.error('创建投稿帖失败：', issueRes.status, detail);
        if (issueRes.status === 401 || issueRes.status === 403) {
          return jsonResponse({ ok: false, error: '投稿服务的 GitHub 令牌无效或权限不足，请联系编者。' }, 500, headers);
        }
        return jsonResponse({ ok: false, error: '投稿存档失败，请稍后再试。' }, 502, headers);
      }

      const issue = await issueRes.json();
      return jsonResponse({ ok: true, url: issue.html_url, files: uploads.length }, 200, headers);
    } catch (err) {
      console.error('投稿处理失败：', err);
      return jsonResponse({ ok: false, error: '投稿提交失败，请稍后再试，或改用 GitHub 投稿。' }, 502, headers);
    }
  }
};
