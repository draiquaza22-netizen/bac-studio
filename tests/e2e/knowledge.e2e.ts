import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

test('explore des fiches reliées et les dates renseignées dans la frise', async ({ page }) => {
  const title = 'Courant daté du test'
  await page.goto('/bibliotheque/nouveau?type=movement&objet=roman')
  await page.getByLabel('Titre de la fiche').fill(title)
  await page.getByLabel('Année de début').fill('1840')
  await page.getByLabel('Année de fin').fill('1900')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()

  await page.goto('/connaissances')
  await page.getByLabel('Rechercher une fiche').fill('courant date')
  await page.locator('.react-flow__node').getByText(title, { exact: true }).click()
  await expect(page.getByRole('link', { name: 'Ouvrir la fiche' })).toBeVisible()

  await page.getByRole('button', { name: 'Frise chronologique' }).click()
  await page.getByRole('combobox', { name: 'Siècle', exact: true }).selectOption('19')
  const result = page.getByRole('link', { name: new RegExp(title) })
  await expect(result).toContainText('1840–1900')
  await result.click()
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()
})

test('enregistre les branches d’une carte mentale et télécharge une image PNG', async ({ page }) => {
  const title = 'Carte témoin'
  await page.goto('/cartes-mentales')
  await page.getByLabel('Sujet central').fill(title)
  await page.getByRole('button', { name: 'Créer la carte' }).click()
  await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible()

  const branch = page.getByLabel('Titre de la nouvelle branche')
  await branch.fill('Idée principale')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Ajouter une sous-branche' })).toBeVisible()
  await branch.fill('Idée secondaire')
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Idée secondaire' })).toBeVisible()
  await page.reload()

  await expect(page.getByRole('button', { name: 'Idée principale' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Idée secondaire' })).toBeVisible()

  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Image', exact: true }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toBe('Carte-témoin.png')
  const png = await readFile(await download.path())
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
})
