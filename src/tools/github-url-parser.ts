import type { ToolModule, ToolOptions, TransformResult } from './types';

function fail(message: string): TransformResult {
  return { status: 'error', error: { message } };
}

export function parseGithubUrl(
  input: string,
  _options: ToolOptions = {},
): TransformResult {
  const text = input.trim();
  if (text === '') return fail('Input is empty');

  let url: URL;
  try {
    url = new URL(text.includes('://') ? text : `https://${text}`);
  } catch {
    return fail('Input is not a valid URL');
  }
  if (url.hostname !== 'github.com' && url.hostname !== 'www.github.com') {
    return fail('Expected a github.com URL');
  }
  const parts = url.pathname.split('/').filter((p) => p !== '');
  if (parts.length < 2) {
    return fail('GitHub URL must contain owner and repository');
  }
  const [owner, repoRaw] = parts;
  const repo = repoRaw.replace(/\.git$/, '');

  let branch: string | undefined;
  let path = '';
  let kind: string | undefined;
  if (parts.length > 3 && (parts[2] === 'blob' || parts[2] === 'tree')) {
    kind = parts[2];
    branch = parts[3];
    path = parts.slice(4).join('/');
  }

  const lines: string[] = [`Owner: ${owner}`, `Repo: ${repo}`];
  if (branch !== undefined) lines.push(`Branch: ${branch}`);
  if (path !== '') lines.push(`Path: ${path}`);
  lines.push(`Clone: https://github.com/${owner}/${repo}.git`);
  lines.push(`SSH clone: git@github.com:${owner}/${repo}.git`);
  if (kind === 'blob' && branch) {
    lines.push(
      `Raw: https://raw.githubusercontent.com/${owner}/${repo}/${branch}/${path}`,
    );
  }
  if (branch) {
    lines.push(
      `Archive: https://github.com/${owner}/${repo}/archive/refs/heads/${branch}.zip`,
    );
  }
  return { status: 'ok', output: lines.join('\n') };
}

const tool: ToolModule = {
  id: 'github-url-parser',
  name: 'GitHub URL Parser',
  category: 'Encode & inspect',
  description: 'Parse a GitHub URL into owner, repo, branch, path, and clone links.',
  keywords: ['github', 'url', 'parse', 'git', 'clone'],
  sample: 'https://github.com/facebook/react/blob/main/README.md',
  outputExtension: '.txt',
  options: [],
  transform: parseGithubUrl,
};

export default tool;
