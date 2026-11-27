import { cpSync, mkdirSync, readFileSync, rmSync } from 'fs'
import { execFileSync } from 'child_process'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const manifest = JSON.parse(readFileSync(join(root, 'vxmod.json'), 'utf8'))

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

await build({
  entryPoints: [join(root, 'src/entry.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: join(dist, 'renderer.js'),
  external: [
    'react',
    'react/jsx-runtime',
    'react-dom',
    'react-dom/client',
    'motion/react',
    '@vx/modkit/renderer',
    '@vx/modkit/shared'
  ],
  logLevel: 'info'
})

// esbuild emits `renderer.css` alongside `renderer.js` when CSS is imported;
// Venus Extracurriculars expects `style.css` at the mod root.
import { existsSync, renameSync } from 'fs'
const emittedCss = join(dist, 'renderer.css')
if (existsSync(emittedCss)) {
  renameSync(emittedCss, join(dist, 'style.css'))
}

cpSync(join(root, 'vxmod.json'), join(dist, 'vxmod.json'))
if (existsSync(join(root, 'README.md'))) {
  cpSync(join(root, 'README.md'), join(dist, 'README.md'))
}

if (process.argv.includes('--zip')) {
  const releaseDir = join(root, 'release')
  mkdirSync(releaseDir, { recursive: true })
  const zipPath = join(releaseDir, `${manifest.id}-${manifest.version}.zip`)
  rmSync(zipPath, { force: true })
  if (process.platform === 'win32') {
    execFileSync(
      'powershell',
      ['-NoProfile', '-Command', `Compress-Archive -Path '${dist}\\*' -DestinationPath '${zipPath}'`],
      { stdio: 'inherit' }
    )
  } else {
    execFileSync('zip', ['-r', zipPath, '.'], { cwd: dist, stdio: 'inherit' })
  }
  console.log(`Packaged ${zipPath}`)
}
