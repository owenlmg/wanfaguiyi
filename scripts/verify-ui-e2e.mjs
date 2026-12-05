import { spawn } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { chromium } from 'playwright-core'

const CHROME_PATH = process.env.ACCEPT_CHROME || '/root/.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell'
const PORT = Number(process.env.WANFA_PORT || 4173)
const BASE_URL = `http://127.0.0.1:${PORT}/xx/`
const EVIDENCE_DIR = path.resolve(process.env.WANFA_EVIDENCE_DIR || 'delivery-evidence')
const SCREENSHOT_DIR = path.join(EVIDENCE_DIR, 'screenshots')
mkdirSync(SCREENSHOT_DIR, { recursive: true })

const VIEWPORTS = [
  { name: '320x568', width: 320, height: 568 },
  { name: '360x800', width: 360, height: 800 },
  { name: '390x844', width: 390, height: 844 },
  { name: '414x896', width: 414, height: 896 },
  { name: '430x932', width: 430, height: 932 },
  { name: '768x1024', width: 768, height: 1024 },
]

function wait(ms) {
  return new Promise(r => setTimeout(r, ms))
}

async function waitForServer(url, timeoutMs = 15000) {
  const start = Date.now()
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url)
      if (res.ok) return
    } catch {}
    await wait(250)
  }
  throw new Error(`Preview server at ${url} did not start within ${timeoutMs}ms`)
}

async function auditCurrentPage(page, label) {
  return await page.evaluate(lbl => {
    const w = window.innerWidth
    const h = window.innerHeight
    const scrollW = document.documentElement.scrollWidth
    const overflowX = Math.max(0, scrollW - w)

    // Check top-right 56x56 host safe zone (within shell right edge)
    const shell = document.querySelector('.v4-shell')
    const shellRect = shell ? shell.getBoundingClientRect() : { right: w, top: 0 }
    const safeLeft = shellRect.right - 56
    const safeBottom = shellRect.top + 56
    const safeViolations = []

    const interactives = document.querySelectorAll('button, a, input, select, textarea')
    const smallTouchTargets = []
    for (const el of interactives) {
      const style = window.getComputedStyle(el)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) continue
      const r = el.getBoundingClientRect()
      if (r.width === 0 || r.height === 0) continue
      const overlapsSafe = r.right > safeLeft + 2 && r.left < shellRect.right && r.top < safeBottom - 2 && r.bottom > shellRect.top
      if (overlapsSafe) {
        safeViolations.push({
          text: (el.textContent || '').trim().slice(0, 20),
          rect: { l: Math.round(r.left), t: Math.round(r.top), r: Math.round(r.right), b: Math.round(r.bottom) },
        })
      }
      if (el.tagName === 'BUTTON' && (r.width < 43 || r.height < 43)) {
        smallTouchTargets.push({
          text: (el.textContent || '').trim().slice(0, 20),
          w: Math.round(r.width),
          h: Math.round(r.height),
        })
      }
    }

    // Broken images
    const brokenImgs = []
    for (const img of document.querySelectorAll('img')) {
      if (!img.complete || img.naturalWidth === 0) {
        brokenImgs.push(img.getAttribute('src') || 'unknown')
      }
    }

    // Emoji check in visible text
    const bodyText = document.body.innerText || ''
    const emojiRegex = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}]/gu
    const emojis = bodyText.match(emojiRegex) || []

    // Forbidden V4 UI text checks
    const forbiddenHits = []
    if (bodyText.includes('预计伤害')) forbiddenHits.push('预计伤害')
    if (bodyText.includes('预计胜率')) forbiddenHits.push('预计胜率')
    if (bodyText.includes('自动下一波')) forbiddenHits.push('自动下一波')
    if (bodyText.includes('弃牌')) forbiddenHits.push('弃牌')

    return {
      label: lbl,
      viewport: `${w}x${h}`,
      overflowX,
      safeViolations,
      smallTouchTargets,
      brokenImgs,
      emojiCount: emojis.length,
      emojis: emojis.slice(0, 5),
      forbiddenHits,
    }
  }, label)
}

async function run() {
  // Start Vite preview server serving production dist/
  if (await fetch(BASE_URL).then(() => true, () => false)) throw new Error(`Port ${PORT} already serves a preview`)
  const server = spawn(process.execPath, [path.resolve('node_modules/vite/bin/vite.js'), 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort', '--outDir', process.env.WANFA_DIST || 'dist'], {
    stdio: ['ignore', 'pipe', 'pipe'],
  })

  const consoleErrors = []
  const pageErrors = []
  const audits = []

  try {
    await waitForServer(BASE_URL)
    const browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox'],
    })

    const context = await browser.newContext({ viewport: { width: 390, height: 844 } })
    const page = await context.newPage()
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text())
    })
    page.on('pageerror', err => pageErrors.push(String(err)))

    // 1. Home Screen
    await page.goto(BASE_URL, { waitUntil: 'networkidle' })
    await wait(500)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'home-390x844.png') })
    audits.push(await auditCurrentPage(page, 'home-390x844'))

    // 2. Create New Character -> EnemySelectView
    await page.getByRole('button', { name: /开启新旅程/ }).click()
    await wait(250)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'create-390x844.png') })
    audits.push(await auditCurrentPage(page, 'create-390x844'))
    await page.getByRole('button', { name: '踏入仙途' }).click()
    await wait(500)
    await page.locator('.v4-toast').waitFor({ state: 'hidden' })
    const forecastCardCount = await page.locator('[data-testid="next-battle-card"]').count()
    const enemyAvatarImgs = await page.locator('.stage-shell img[src*="/art/enemies/"]').count()
    if (forecastCardCount !== 1 || enemyAvatarImgs !== 0) {
      throw new Error(`Expected 1 fixed next-battle card with 0 enemy avatars, got cards=${forecastCardCount}, avatars=${enemyAvatarImgs}`)
    }
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'enemy-select-390x844.png') })
    audits.push(await auditCurrentPage(page, 'enemy-select-390x844'))

    // 3. Enter Safe Battle -> BattleView + SettlementOverlay + VictoryRewardView
    const startBtns = page.getByRole('button', { name: '开始问道' })
    await startBtns.first().click()
    await wait(500)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'battle-390x844.png') })
    audits.push(await auditCurrentPage(page, 'battle-390x844'))
    // WF-008: Verify persistent 5-tab bottom nav is visible during battle and non-destructive
    const battleHasNav = await page.locator('.v4-bottom-nav').isVisible().catch(() => false)
    if (battleHasNav) {
      await page.locator('.v4-bottom-nav button', { hasText: '修行' }).click()
      await wait(200)
    }
    const battleProtectedOnNav = await page.locator('.hand-zone').isVisible().catch(() => false)

    // Strike loop until battle ends (max 6 strikes)
    let capturedSettlement = false
    for (let step = 0; step < 6; step++) {
      const stillInBattle = await page.locator('.hand-zone').isVisible().catch(() => false)
      if (!stillInBattle) break
      const handCards = page.locator('.hand-zone .v4-card-tile')
      const handCount = await handCards.count().catch(() => 0)
      for (let c = 0; c < Math.min(3, handCount); c++) {
        await handCards.nth(c).click().catch(() => {})
        await wait(80)
      }
      const strikeBtn = page.locator('.strike-btn')
      if (await strikeBtn.isEnabled().catch(() => false)) {
        await strikeBtn.click()
        await wait(350)
        if (!capturedSettlement) {
          await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'settlement-390x844.png') })
          capturedSettlement = true
        }
        // Wait for strike choreography either to auto-return (ongoing strike) OR show explicit 「继续」 button (terminal strike)
        const deadline = Date.now() + 9000
        while (Date.now() < deadline) {
          const contBtn = page.locator('[data-testid="settlement-continue-btn"]')
          if (await contBtn.isVisible().catch(() => false)) {
            if (await contBtn.isEnabled().catch(() => false)) {
              await contBtn.click()
              await wait(250)
              break
            }
          }
          const barVisible = await page.locator('[data-testid="strike-scoreboard"]').isVisible().catch(() => false)
          if (!barVisible) break
          await wait(120)
        }
        await page.locator('[data-testid="strike-scoreboard"]').waitFor({ state: 'hidden', timeout: 2500 }).catch(() => {})
      }
      await wait(250)
    }

    // Victory screen check + S01 reload idempotency test
    const onVictory = await page.locator('.victory-page').isVisible().catch(() => false)
    let s01ReloadIdempotent = false
    if (onVictory) {
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'victory-390x844.png') })
      audits.push(await auditCurrentPage(page, 'victory-390x844'))
      const beforeTitles = await page.locator('.opp-choice-card').allInnerTexts()
      // Reload browser mid-victory!
      await page.reload({ waitUntil: 'networkidle' })
      await wait(450)
      await page.getByRole('button', { name: /继续修行/ }).click()
      await wait(450)
      const afterTitles = await page.locator('.opp-choice-card').allInnerTexts()
      s01ReloadIdempotent = JSON.stringify(beforeTitles) === JSON.stringify(afterTitles) && afterTitles.length === 3
      // Select a non-event opportunity and confirm via fixed 确认领取 button
      const nonEventChoice = page.locator('.opp-choice-card').filter({ hasNotText: '修行奇遇' }).first()
      if ((await nonEventChoice.count()) > 0) {
        await nonEventChoice.click()
      } else {
        await page.locator('.opp-choice-card').first().click()
      }
      await wait(150)
      await page.locator('[data-testid="victory-confirm-btn"]').click()
      await wait(450)
      // Close any picker/event modal cleanly via last (safe/cancel/leave) button
      for (let m = 0; m < 2; m++) {
        const modalBtn = page.locator('.v4-modal button').last()
        if (await modalBtn.isVisible().catch(() => false)) {
          await modalBtn.click()
          await wait(300)
        }
      }
    }

    // 4. CultivationView (修行)
    await page.locator('.v4-bottom-nav button', { hasText: '修行' }).click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'cultivation-390x844.png') })
    audits.push(await auditCurrentPage(page, 'cultivation-390x844'))

    // 5. LibraryView (纳戒) & CardDetailView + WF-012 本命灵牌 filter (inside unified V4FilterSheet)
    await page.locator('.v4-bottom-nav button', { hasText: '纳戒' }).click()
    await wait(450)
    await page.locator('[data-testid="library-filter-btn"]').click()
    await wait(250)
    const wf012HasNatalFilter = await page.locator('[data-filter-group="status"][data-filter-value="natal"]').count() > 0
    await page.locator('[data-testid="v4-filter-sheet"] .sheet-close-btn').click()
    await wait(250)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'library-390x844.png') })
    audits.push(await auditCurrentPage(page, 'library-390x844'))

    await page.locator('.lib-grid .v4-card-tile:not(.unowned)').first().click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'card-detail-390x844.png') })
    audits.push(await auditCurrentPage(page, 'card-detail-390x844'))
    const detailText = await page.evaluate(() => document.body.innerText)
    const hasDismantle = detailText.includes('分解')
    await page.locator('.v4-back-btn').first().click()
    await wait(350)

    // 6. DaoRecordView (道录) + Subpage (NO sidebar!)
    await page.locator('.v4-bottom-nav button', { hasText: '道录' }).click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dao-record-390x844.png') })
    audits.push(await auditCurrentPage(page, 'dao-record-390x844'))

    await page.locator('button', { hasText: '战斗纪录' }).first().click()
    await wait(400)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'dao-record-sub-390x844.png') })
    audits.push(await auditCurrentPage(page, 'dao-record-sub-390x844'))
    await page.locator('.v4-back-btn').first().click()
    await wait(300)

    // 7. TianjiView (天机) + S03 Invalid JSON rejection
    await page.locator('.v4-bottom-nav button', { hasText: '天机' }).click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tianji-390x844.png') })
    audits.push(await auditCurrentPage(page, 'tianji-390x844'))

    for (const [caption, file] of [['声音设置', 'audio'], ['战斗演出', 'animation'], ['游戏说明', 'guide']]) {
      await page.locator('.tj-card', { hasText: caption }).click()
      await page.screenshot({ path: path.join(SCREENSHOT_DIR, `${file}-390x844.png`) })
      audits.push(await auditCurrentPage(page, `${file}-390x844`))
      await page.locator('.v4-back-btn').first().click()
    }
    await page.locator('.tj-card', { hasText: '存档管理' }).click()
    await wait(350)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'tianji-saves-390x844.png') })
    audits.push(await auditCurrentPage(page, 'tianji-saves-390x844'))
    // Test invalid JSON import rejection (S03)
    const ta = page.locator('textarea')
    await ta.fill('{"schemaVersion":9,"broken":true}')
    await page.getByRole('button', { name: '校验并预览' }).click()
    await wait(250)
    const s03RejectedInvalid = await page.evaluate(() => document.body.innerText.includes('校验未通过') || document.body.innerText.includes('不支持') || document.body.innerText.includes('版本'))

    // 8. Import valid V4 Ascended & Reincarnation saves via TianjiView to verify Breakthrough, Endless & Reincarnation UI!
    const baseSave = await page.evaluate(async () => {
      return await new Promise((resolve, reject) => {
        const req = indexedDB.open('wanfa-guiyi-v4', 1)
        req.onsuccess = () => {
          const db = req.result
          const tx = db.transaction('saves', 'readonly')
          const g = tx.objectStore('saves').get('slot-1')
          g.onsuccess = () => resolve(g.result)
          g.onerror = () => reject(g.error)
        }
        req.onerror = () => reject(req.error)
      })
    })

    // 8a. Import Realm 9 Layer 9 Ready for Nine-Heaven Tribulation (BreakthroughView) + WF-004 + WF-009
    const tribSave = structuredClone(baseSave)
    tribSave.slotId = 2
    tribSave.name = '太虚剑尊'
    tribSave.realm = 9
    tribSave.layer = 9
    tribSave.cultivation = 9999999
    tribSave.daoYuan = 30
    tribSave.ascended = false
    tribSave.unlockedEffects = ['紫霄仙光']
    tribSave.equippedEffect = '紫霄仙光'
    tribSave.unlockedCardBacks = ['仙缘照影']
    tribSave.equippedCardBack = '仙缘照影'
    for (const c of Object.values(tribSave.ownedCards)) {
      c.level = 70
      c.grade = 6
      c.mastery = 999
      c.evolutions = { xuan: 'A', di: 'A', tian: 'A', sheng: 'A', xian: 'A' }
    }
    await page.locator('[data-testid="import-slot-2"]').click()
    await ta.fill(JSON.stringify(tribSave))
    await page.getByRole('button', { name: '校验并预览' }).click()
    await wait(250)
    await page.getByRole('button', { name: /确认覆盖槽位/ }).click()
    await wait(500)
    // WF-009 + WF-004 check: open Library -> check 仙缘照影 card-back -> open CardDetail -> test full-respec per-tier A/B/C
    await page.locator('.v4-bottom-nav button', { hasText: '纳戒' }).click()
    await wait(350)
    const wf009CardBackApplied = (await page.locator('[data-card-back="仙缘照影"]').count()) > 0
    await page.locator('.lib-grid .v4-card-tile:not(.unowned)').first().click()
    await wait(350)
    await page.getByRole('button', { name: /进化/ }).first().click()
    await wait(250)
    await page.getByRole('button', { name: /整卡重修/ }).click()
    await wait(250)
    const wf004FullRespecHasTierButtons = (await page.locator('.full-respec-box .fr-opt-btn').count()) === 15
    await page.getByRole('button', { name: '玄品选B' }).click()
    await page.getByRole('button', { name: '地品选C' }).click()
    await page.getByRole('button', { name: /确认整卡重修/ }).click()
    await wait(300)
    await page.locator('.v4-back-btn').first().click()
    await wait(300)
    await page.locator('.v4-bottom-nav button', { hasText: '修行' }).click()
    await wait(350)
    await page.locator('button', { hasText: /九重天劫|境界突破|渡劫/ }).first().click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'breakthrough-390x844.png') })
    audits.push(await auditCurrentPage(page, 'breakthrough-390x844'))
    await page.locator('.v4-back-btn').first().click()
    await wait(300)

    // 8b. Import Ascended Save -> EndlessView
    const endSave = structuredClone(tribSave)
    endSave.slotId = 2
    endSave.ascended = true
    endSave.daoLevel = 25
    endSave.daoExp = 1800
    endSave.endlessHighestFloor = 18
    endSave.endlessSelectedFloor = 19
    endSave.endlessManualRecords = { card_01: 18, card_02: 12, card_03: 15, card_04: 10, card_05: 14 }
    await page.locator('.v4-bottom-nav button', { hasText: '天机' }).click()
    await wait(300)
    await page.locator('.tj-card', { hasText: '存档管理' }).click()
    await wait(300)
    await page.locator('[data-testid="import-slot-2"]').click()
    await page.locator('textarea').fill(JSON.stringify(endSave))
    await page.getByRole('button', { name: '校验并预览' }).click()
    await wait(250)
    await page.getByRole('button', { name: /确认覆盖槽位/ }).click()
    await wait(500)
    await page.locator('button', { hasText: /无尽问道/ }).first().click()
    await wait(450)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'endless-390x844.png') })
    audits.push(await auditCurrentPage(page, 'endless-390x844'))
    await page.locator('.v4-back-btn').first().click()
    await wait(300)

    // 8c. Import Reincarnation Active Save -> ReincarnationView
    const reincSave = structuredClone(baseSave)
    reincSave.slotId = 3
    reincSave.name = '轮回道人'
    reincSave.realm = 4
    reincSave.layer = 5
    reincSave.reincarnation = {
      active: true,
      stage: 1,
      wins: 0,
      stageResults: ['pending', 'pending', 'pending'],
      deathRealm: 4,
      deathLayer: 5,
      deathCultivation: 1200,
      deathCultivationReq: 3000,
      deathDaoLevel: 0,
      ascended: false,
      fromTribulation: false,
      specialNoLoss: false,
      summaryApplied: false,
    }
    await page.locator('.v4-bottom-nav button', { hasText: '天机' }).click()
    await wait(300)
    await page.locator('.tj-card', { hasText: '存档管理' }).click()
    await wait(300)
    await page.locator('[data-testid="import-slot-3"]').click()
    await page.locator('textarea').fill(JSON.stringify(reincSave))
    await page.getByRole('button', { name: '校验并预览' }).click()
    await wait(250)
    await page.getByRole('button', { name: /确认覆盖槽位/ }).click()
    await wait(500)
    await page.screenshot({ path: path.join(SCREENSHOT_DIR, 'reincarnation-390x844.png') })
    audits.push(await auditCurrentPage(page, 'reincarnation-390x844'))

    // 9. Multi-Viewport Audit across ALL 6 V4 Viewports (320x568 .. 768x1024) on Slot 1 Battle & EnemySelect!
    for (const vp of VIEWPORTS) {
      const vpCtx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } })
      const vpPage = await vpCtx.newPage()
      vpPage.on('console', msg => {
        if (msg.type() === 'error') consoleErrors.push(`[${vp.name}] ${msg.text()}`)
      })
      vpPage.on('pageerror', err => pageErrors.push(`[${vp.name}] ${String(err)}`))

      await vpPage.goto(BASE_URL, { waitUntil: 'networkidle' })
      await wait(400)
      await vpPage.getByRole('button', { name: /开启新旅程/ }).click()
      await wait(200)
      await vpPage.getByRole('button', { name: '踏入仙途' }).click()
      await wait(450)
      if (vp.name !== '390x844') {
        await vpPage.screenshot({ path: path.join(SCREENSHOT_DIR, `enemy-select-${vp.name}.png`) })
      }
      audits.push(await auditCurrentPage(vpPage, `enemy-select-${vp.name}`))

      // Verify single fixed next-battle forecast matches the opponent entered in combat.
      const forecastName = (await vpPage.locator('[data-testid="next-battle-card"] .nbc-name').innerText()).trim()
      await vpPage.getByRole('button', { name: '开始问道' }).first().click()
      await wait(450)
      const battleEnemyName = (await vpPage.locator('.enemy-scene-name, .enemy-name').first().innerText()).trim()
      if (battleEnemyName !== forecastName) {
        throw new Error(`Started wrong fixed opponent: expected ${forecastName}, got ${battleEnemyName}`)
      }
      if (vp.name !== '390x844') {
        await vpPage.screenshot({ path: path.join(SCREENSHOT_DIR, `battle-${vp.name}.png`) })
      }
      audits.push(await auditCurrentPage(vpPage, `battle-${vp.name}`))
      await vpCtx.close()
    }

    await browser.close()

    const report = {
      generatedAt: new Date().toISOString(),
      consoleErrors,
      pageErrors,
      s01ReloadIdempotent,
      s03RejectedInvalid,
      hasDismantleButton: hasDismantle,
      battleHasNav,
      battleProtectedOnNav,
      wf012HasNatalFilter,
      wf009CardBackApplied,
      wf004FullRespecHasTierButtons,
      audits,
      summary: {
        totalAudits: audits.length,
        overflowViolations: audits.filter(a => a.overflowX > 1).length,
        safeZoneViolations: audits.filter(a => a.safeViolations.length > 0).length,
        smallTouchTargetPages: audits.filter(a => a.smallTouchTargets.length > 0).length,
        brokenImagePages: audits.filter(a => a.brokenImgs.length > 0).length,
        emojiPages: audits.filter(a => a.emojiCount > 0).length,
        forbiddenTextPages: audits.filter(a => a.forbiddenHits.length > 0).length,
      },
    }

    mkdirSync(EVIDENCE_DIR, { recursive: true })
    writeFileSync(path.join(EVIDENCE_DIR, 'v4-ui-e2e.json'), JSON.stringify(report, null, 2), 'utf8')
    console.log('[V4 UI E2E] Summary:', JSON.stringify(report.summary))
    console.log('[V4 UI E2E] Flags:', {
      consoleErrors: consoleErrors.length,
      pageErrors: pageErrors.length,
      s01ReloadIdempotent,
      s03RejectedInvalid,
      hasDismantleButton: hasDismantle,
      battleHasNav,
      battleProtectedOnNav,
      wf012HasNatalFilter,
      wf009CardBackApplied,
      wf004FullRespecHasTierButtons,
    })

    if (
      consoleErrors.length > 0 ||
      pageErrors.length > 0 ||
      report.summary.overflowViolations > 0 ||
      report.summary.safeZoneViolations > 0 ||
      report.summary.smallTouchTargetPages > 0 ||
      report.summary.brokenImagePages > 0 ||
      report.summary.emojiPages > 0 ||
      report.summary.forbiddenTextPages > 0 ||
      !s01ReloadIdempotent ||
      !s03RejectedInvalid ||
      !battleHasNav ||
      !battleProtectedOnNav ||
      !wf012HasNatalFilter ||
      !wf009CardBackApplied ||
      !wf004FullRespecHasTierButtons ||
      hasDismantle
    ) {
      console.error('[V4 UI E2E] FAILURES DETECTED — see v4-ui-e2e.json')
      for (const a of audits) {
        if (a.overflowX > 1 || a.safeViolations.length || a.smallTouchTargets.length || a.brokenImgs.length || a.emojiCount || a.forbiddenHits.length) {
          console.error('  Audit issue:', JSON.stringify(a))
        }
      }
      if (consoleErrors.length) console.error('  Console errors:', consoleErrors)
      if (pageErrors.length) console.error('  Page errors:', pageErrors)
      process.exitCode = 1
    } else {
      console.log('[V4 UI E2E] ALL CHECKS PASSED 100%!')
    }
  } finally {
    server.kill('SIGKILL')
  }
}

run()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch(err => {
    console.error(err)
    process.exit(1)
  })
