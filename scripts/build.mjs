import { cpSync, existsSync, mkdirSync, readFileSync, rmSync } from 'fs'
import { execFileSync } from 'child_process'
import { dirname, join, resolve } from 'path'
import { fileURLToPath } from 'url'
import { build } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const manifest = JSON.parse(readFileSync(join(root, 'vxmod.json'), 'utf8'))
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

// The game's loader requires `<mods>/<id>/<version>/` to match the manifest, and the zip is
// named from the manifest, so a drifted version ships a broken release. Refuse to build one.
if (manifest.version !== pkg.version) {
  console.error(
    `Version mismatch: package.json is ${pkg.version} but vxmod.json is ${manifest.version}.\n` +
      'Run `node scripts/sync-version.mjs` (or bump with `npm version <x.y.z>`), then build again.'
  )
  process.exit(1)
}
if (!/^\d+\.\d+\.\d+$/.test(manifest.version)) {
  console.error(`vxmod.json version "${manifest.version}" must be strict major.minor.patch.`)
  process.exit(1)
}

rmSync(dist, { recursive: true, force: true })
mkdirSync(dist, { recursive: true })

await build({
  entryPoints: [join(root, 'src/entry.ts')],
  bundle: true,
  format: 'esm',
  platform: 'browser',
  target: 'es2022',
  outfile: join(dist, 'renderer.js'),
  // CSS is imported as a string and injected by src/entry.ts, so no style.css is shipped: the
  // game serves installed mods' files uncache-busted, and a separate sheet can go stale.
  loader: { '.css': 'text' },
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

cpSync(join(root, 'vxmod.json'), join(dist, 'vxmod.json'))
if (existsSync(join(root, 'README.md'))) {
  cpSync(join(root, 'README.md'), join(dist, 'README.md'))
}

if (process.argv.includes('--zip')) {
  const releaseDir = join(root, 'release')
  mkdirSync(releaseDir, { recursive: true })
  const zipPath = join(releaseDir, `${manifest.id}-${manifest.version}.zip`)
  rmSync(zipPath, { force: true })

  // The game only loads installed mods from `data/mods/<id>/<version>/`, so the zip carries that
  // layout itself: players extract it straight into `data/mods/` and nothing needs renaming.
  const stage = join(releaseDir, '.stage')
  rmSync(stage, { recursive: true, force: true })
  cpSync(dist, join(stage, manifest.id, manifest.version), { recursive: true })
  try {
    if (process.platform === 'win32') {
      // Windows' own bsdtar (10+), by full path so Git Bash's GNU tar (which cannot write zips) never
      // wins on PATH. Unlike Compress-Archive on PowerShell 5.1 it writes `/` separators.
      const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
      execFileSync(tar, ['-a', '-c', '-f', zipPath, manifest.id], { cwd: stage, stdio: 'inherit' })
    } else {
      execFileSync('zip', ['-r', zipPath, manifest.id], { cwd: stage, stdio: 'inherit' })
    }
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
  console.log(`Packaged ${zipPath}`)
}
