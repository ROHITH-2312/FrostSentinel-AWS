// Bundle Vite's single entry and its resources into a file users can double-click.
import { readFileSync, writeFileSync } from 'node:fs'
import { extname, join } from 'node:path'
import { Script } from 'node:vm'

const read = path => readFileSync(join('dist',path),'utf8')
const types = {'.svg':'image/svg+xml','.webp':'image/webp','.woff2':'font/woff2','.woff':'font/woff'}
function inline(path) {
  const type = types[extname(path)]
  if (!type) throw Error('Unsupported file ' + path)
  return 'data:' + type + ';base64,' + readFileSync(join('dist', path)).toString('base64')
}
let html = read('index.html')
const script = html.match(/<script type="module"[^>]*src="([^"]+)"[^>]*><\/script>/)
const style = html.match(/<link rel="stylesheet"[^>]*href="([^"]+)"[^>]*>/)
const icon = inline('favicon.svg')
const js = read(script[1]).replaceAll('./favicon.svg',icon).replace(/<\/script/gi, '<\\/script')
new Script(js)
const css = read(style[1]).replace(/url\((["']?)([^)'"]+)\1\)/g, (match, _q, path) =>
  path.startsWith('data:') ? match : 'url("' + inline(join('assets',path)) + '")')
html = html.replace(/<script>\s*if \(location\.protocol[^]*?<\/script>/, '')
  .replace('./favicon.svg',icon)
  .replace(script[0],'')
  .replace(style[0], () => '<style>' + css + '</style>')
  .replace('</body>', () => '<script>(()=>{' + js + '\n})();</script></body>')
const packages = ['react','react-dom','scheduler','lucide-react','@fontsource-variable/dm-sans','@fontsource/noto-sans-devanagari']
const credits = packages.map(p => p + '\n' + readFileSync(join('node_modules',p,'LICENSE'),'utf8')).join('\n\n')
writeFileSync('public/third-party.txt',credits)
html = html.replace('</html>', () => '<!--\n' + credits.replaceAll('--','- -') + '\n-->\n</html>')
if (/(?:src|href)="(?:\.\/|\/)|url\((?!["']?(?:data:|#))|<script [^>]*src=/.test(html)) throw Error('An external asset remains in the standalone file')
writeFileSync('../FrostSentinel.html',html)
console.log('Created standalone FrostSentinel.html, ' + (Buffer.byteLength(html) / 1024 / 1024).toFixed(2) + ' MiB')

