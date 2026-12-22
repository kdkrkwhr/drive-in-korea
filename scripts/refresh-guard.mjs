import {execFileSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {koreaDay} from '../model.mjs';

const BOT_AUTHOR = 'github-actions[bot]';

// A delayed schedule or a push must not replace a snapshot that a person confirmed for the same KST day.
// workflow_dispatch stays available when someone explicitly asks for a fresh collection.
export function autoRefreshGuard(event, now, updatedAt, commitAuthor) {
  if (event !== 'schedule' && event !== 'push') return {skip: false};
  if (!updatedAt || Number.isNaN(Date.parse(updatedAt))) return {skip: false};
  if (koreaDay(new Date(updatedAt)) !== koreaDay(now)) return {skip: false};
  const author = String(commitAuthor ?? '').trim();
  if (!author || author.includes(BOT_AUTHOR)) return {skip: false};
  return {skip: true, author};
}

async function apiDataCommitAuthor(repo) {
  try {
    const response = await fetch('https://api.github.com/repos/' + repo + '/commits?path=theater-data/latest.json&per_page=1', {headers: {Accept: 'application/vnd.github+json', 'User-Agent': 'DriveInKorea/1.0'}, signal: AbortSignal.timeout(10000)});
    if (!response.ok) return '';
    const [commit] = await response.json();
    const author = commit?.commit?.author;
    return author?.name ? author.name + ' <' + (author.email || '') + '>' : '';
  } catch {
    return '';
  }
}

// Actions checks out only the latest commit, so the file log is empty when HEAD changed another file.
export async function lastDataCommitAuthor(dir = '.') {
  if (!existsSync(path.join(dir, '.git'))) return '';
  try {
    const author = execFileSync('git', ['log', '-1', '--format=%an <%ae>', '--', 'theater-data/latest.json'], {cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore']}).trim();
    if (author) return author;
  } catch { /* fall back to the public commit list */ }
  const repo = process.env.GITHUB_REPOSITORY;
  return repo ? apiDataCommitAuthor(repo) : '';
}
