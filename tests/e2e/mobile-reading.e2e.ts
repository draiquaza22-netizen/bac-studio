import { expect, test } from '@playwright/test'

test.use({
  viewport: { width: 430, height: 932 },
  deviceScaleFactor: 3,
  isMobile: true,
  hasTouch: true,
  colorScheme: 'dark',
})

test('lit un passage annoté en continu sur mobile et ouvre son analyse sous la ligne', async ({
  page,
}) => {
  const quote = 'Une phrase annotée traverse plusieurs lignes quand l’écran est étroit. '
    .repeat(3)
    .trim()
  const firstLine = `Avant le passage, ${quote} Après le passage.`
  const lastLine = 'x'.repeat(170)
  const interpretation = 'Le passage prend sens dans la continuité du paragraphe.'

  await page.goto('/bibliotheque/nouveau?type=reading&objet=roman')
  await page.getByLabel('Titre de la fiche').fill('Lecture sur téléphone')
  await page.getByLabel('Numéro de la première ligne').fill('98')
  await page.getByLabel('Extrait intégral', { exact: false }).fill([firstLine, '', lastLine].join('\n'))
  await page.getByRole('button', { name: 'Ajouter une analyse' }).click()
  await page.getByRole('textbox', { name: 'Citation', exact: true }).fill(quote)
  await page.getByRole('textbox', { name: 'Interprétation', exact: true }).fill(interpretation)
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Lecture sur téléphone' })).toBeVisible()

  const text = page.getByRole('region', { name: 'Texte original' })
  const row = text.locator('[data-reading-line="98"]')
  const highlight = row.getByRole('button', { name: quote, exact: true })
  await expect(row.locator('.reading-line-content')).toHaveText(firstLine)
  await expect(text.locator('.reading-line-number')).toHaveText(['98', '99', '100'])
  expect(await highlight.evaluate((element) => element.getClientRects().length)).toBeGreaterThan(1)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(430)

  await highlight.tap()
  const inlineAnalysis = text.getByRole('region', { name: 'Analyse du passage' })
  await expect(inlineAnalysis).toBeVisible()
  await expect(inlineAnalysis).toBeFocused()
  await expect(row.locator('+ .reading-inline-analysis')).toContainText(interpretation)
  await expect(inlineAnalysis).toHaveCSS('position', 'static')
  await inlineAnalysis.getByRole('button', { name: 'Fermer l’analyse' }).tap()
  await expect(inlineAnalysis).toHaveCount(0)
  await expect(highlight).toBeFocused()

  await page.getByRole('button', { name: 'Analyse', exact: true }).tap()
  await expect(page.getByText(interpretation, { exact: false }).filter({ visible: true })).toBeVisible()
  await page.getByRole('button', { name: quote, exact: true }).tap()
  await expect(row).toBeVisible()
  await expect(inlineAnalysis).toHaveCount(0)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(430)
})
