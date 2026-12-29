// Викладає зібраний сайт на GitHub Pages: гілка gh-pages, лише готові файли, без коду й даних.
// Адреса й відкритий ключ сервера лежать у .env.site; без них сайт працює сам, без входу.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = process.env.PAGES_REPO ?? 'vlo0D/rodovid', URL = `https://github.com/${REPO}.git`;
const run = (cmd, args, cwd) => execFileSync(cmd, args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }).trim();

run('npx', ['tsc', '--noEmit']);
run('npx', ['vite', 'build', '--mode', 'site', '--outDir', 'dist-site', '--emptyOutDir']);

const dir = mkdtempSync(join(tmpdir(), 'pages-')), git = (...a) => run('git', a, dir);
try {
  const live = run('git', ['ls-remote', URL, 'refs/heads/gh-pages']);
  if (live) run('git', ['clone', '--quiet', '--depth', '1', '--branch', 'gh-pages', URL, dir]);
  else { git('init', '--quiet', '-b', 'gh-pages'); git('remote', 'add', 'origin', URL); }
  for (const f of readdirSync(dir)) if (f !== '.git') rmSync(join(dir, f), { recursive: true });
  cpSync('dist-site', dir, { recursive: true });
  writeFileSync(join(dir, '.nojekyll'), '');
  git('add', '-A');
  if (!git('status', '--porcelain')) console.log('Нічого нового');
  else {
    // Адреса GitHub замість справжньої пошти: історія гілки відкрита всім
    const me = JSON.parse(run('gh', ['api', 'user'])), mail = `${me.id}+${me.login}@users.noreply.github.com`;
    git('-c', `user.name=${me.login}`, '-c', `user.email=${mail}`, 'commit', '--quiet', '-m', 'Оновлення сайту\n\nCo-Authored-By: Claude Opus 5.6 <noreply@anthropic.com>');
    git('push', '--quiet', 'origin', 'gh-pages');
    console.log('Викладено', git('rev-parse', '--short', 'HEAD'), existsSync('.env.site') ? 'зі входом' : 'без входу');
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
