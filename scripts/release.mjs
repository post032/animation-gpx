import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath, ...args], { stdio: 'inherit' });

function release() {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--dry-run')) throw Error('Допустимый параметр: --dry-run');
  const preview = args.includes('--dry-run');
  if (git('branch', '--show-current') !== 'main') throw Error('Для публикации перейдите на ветку main.');
  const { version } = JSON.parse(readFileSync('package.json', 'utf8'));
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw Error('Нужна версия формата X.Y.Z.');
  const [major, minor, patch] = version.split('.');
  const next = major + '.' + minor + '.' + (Number(patch) + 1);
  const tag = 'v' + next;
  if (git('tag', '--list', tag)) throw Error('Тег ' + tag + ' уже существует.');
  const unknown = git('ls-files', '--others', '--exclude-standard', '--', '.', ':(exclude)disabled/**', ':(exclude)scripts/release.mjs');
  if (unknown) throw Error('Есть новые файлы. Добавьте нужные через git add, остальные исключите через .gitignore.\n' + unknown);
  console.log('GPX Motion ' + version + ' → ' + tag);
  console.log(git('status', '--short', '--untracked-files=no'));
  console.log('В коммит войдут изменения отслеживаемых файлов, scripts/release.mjs и новая версия в package.json и package-lock.json.');
  if (preview) return;
  const refs = git('ls-remote', '--refs', 'origin', 'refs/heads/main', 'refs/tags/' + tag);
  if (refs.includes('refs/tags/' + tag)) throw Error('На origin уже есть ' + tag);
  const remote = refs.split(/\s/)[0];
  if (!remote || git('merge-base', 'HEAD', remote) !== remote)
    throw Error('Сначала синхронизируйте main с origin/main.');
  npm('run', 'check');
  npm('run', 'build');
  npm('version', next, '--no-git-tag-version', '--ignore-scripts');
  git('add', '-u');
  git('add', '--', 'scripts/release.mjs', 'package.json', 'package-lock.json');
  git('diff', '--cached', '--check');
  git('commit', '-m', 'Release ' + tag);
  git('tag', tag);
  const push = ['push', '--atomic', 'origin', 'main', 'refs/tags/' + tag];
  try {
    git(...push);
  } catch (error) {
    console.error('Коммит и тег созданы локально. Для повторной отправки той же версии выполните git ' + push.join(' '));
    throw error;
  }
  console.log(tag + ' отправлен. Проверьте сборку установщиков в GitHub Actions.');
}

try { release(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
