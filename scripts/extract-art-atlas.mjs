import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'

const [source, colsText, rowsText, ...ids] = process.argv.slice(2)
const cols = Number(colsText), rows = Number(rowsText)
if (!source || !Number.isSafeInteger(cols) || !Number.isSafeInteger(rows) || cols < 1 || rows < 1 ||
    ids.length !== cols * rows || ids.some(id => !/^(enemy|card)_\d\d$/.test(id))) {
  throw new Error('Usage: extract-art-atlas.mjs source.png columns rows enemy_01 enemy_02 ...')
}

const browser = await chromium.launch({ executablePath: process.env.ACCEPT_CHROME, args: ['--no-sandbox'] })
try {
  const page = await browser.newPage()
  const encoded = (await readFile(source)).toString('base64')
  const tiles = await page.evaluate(async ({encoded, cols, rows}) => {
    const image = new Image()
    image.src = 'data:image/png;base64,' + encoded
    await image.decode()
    const tiles = []
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const x = Math.round(col * image.width / cols)
        const y = Math.round(row * image.height / rows)
        const width = Math.round((col + 1) * image.width / cols) - x - 6
        const height = Math.round((row + 1) * image.height / rows) - y - 6
        canvas.width = width
        canvas.height = height
        ctx.drawImage(image, x + 3, y + 3, width, height, 0, 0, width, height)
        tiles.push(canvas.toDataURL('image/webp', .9).split(',')[1])
      }
    }
    return tiles
  }, {encoded, cols, rows})
  const destinations = { enemy: 'public/art/enemies', card: 'public/cards/v4' }
  await Promise.all(Object.values(destinations).map(folder => mkdir(folder, {recursive:true})))
  await Promise.all(tiles.map((tile, i) => {
    const id = ids[i]
    const folder = destinations[id.split('_')[0]]
    return writeFile(`${folder}/${id}.webp`, Buffer.from(tile,'base64'))
  }))
} finally {
  await browser.close()
}
