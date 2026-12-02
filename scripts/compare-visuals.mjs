import { readdir, mkdir, writeFile, mkdtemp, rm, symlink } from 'node:fs/promises'
import { resolve, join } from 'node:path'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright-core'

const shots = process.argv[2] ?? 'delivery-evidence/final/screenshots'
const output = process.argv[3] ?? 'delivery-evidence/final/comparison'
const reference = 'V4规范包/02-UI/参考图'
const mapping = {
  home:19,create:19,audio:19,animation:19,guide:19,'enemy-select':26,battle:28,settlement:11,victory:11,cultivation:8,library:7,
  'card-detail':5,breakthrough:24,reincarnation:20,endless:17,'dao-record':21,
  'dao-record-sub':21,tianji:19,'tianji-saves':19
}
const browser = await chromium.launch({ executablePath:process.env.ACCEPT_CHROME,args:['--no-sandbox'] })
const temp = await mkdtemp(join(tmpdir(),'wanfa-review-'))
try {
  await mkdir(output,{recursive:true})
  await symlink(resolve(shots),join(temp,'actual'),'dir')
  await symlink(resolve(reference),join(temp,'refs'),'dir')
  const images = await readdir(reference)
  const actual = new Set(await readdir(shots))
  const page = await browser.newPage({viewport:{width:810,height:910}})
  for (const [name, number] of Object.entries(mapping)) {
    const file = name+'-390x844.png'
    if (!actual.has(file)) continue
    const original = images.find(f=>f.startsWith(String(number).padStart(2,'0')+'-'))
    if (!original) throw new Error('Missing reference '+number)
    await writeFile(join(temp,'compare.html'),`<!doctype html><meta charset=utf-8><style>
    html{background:#10131b;color:#f2e9d5;font:16px sans-serif}body{display:flex;margin:8px;gap:8px}
    figure{width:390px;margin:0}figcaption{padding:7px}img{width:390px;height:844px;object-fit:contain;background:#080b12}
    </style><figure><figcaption>V4 · ${number}</figcaption><img src="refs/${encodeURIComponent(original)}"></figure>
    <figure><figcaption>${name} · Chromium 390 × 844</figcaption><img src="actual/${encodeURIComponent(file)}"></figure>`)
    await page.goto(pathToFileURL(join(temp,'compare.html')).href)
    if (await page.locator('img').evaluateAll(imgs=>imgs.some(i=>!i.naturalWidth))) throw new Error('Image decode failed: '+name)
    await page.screenshot({path:join(output,name+'.png')})
  }
} finally {
  await browser.close()
  await rm(temp,{recursive:true,force:true})
}
