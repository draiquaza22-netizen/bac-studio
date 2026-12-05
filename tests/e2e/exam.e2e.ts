import { expect, test } from '@playwright/test'

test('reprend le brouillon et le chronomètre d’un écrit après un rechargement', async ({ page }) => {
  await page.goto('/ecrit')
  await page
    .getByLabel('Énoncé', { exact: true })
    .fill('Comment un lieu peut-il orienter la compréhension d’un récit ?')
  await page.getByRole('button', { name: 'Commencer la composition' }).click()
  const draft = 'Introduction et plan en deux parties'
  const composition = 'La description construit le point de vue du lecteur.'
  await page.getByLabel('Notes de préparation').fill(draft)
  await page.getByRole('textbox', { name: 'Rédaction', exact: true }).fill(composition)
  await expect(page.getByText('Brouillon sauvegardé', { exact: true })).toBeVisible()

  await page.reload()
  await page.getByRole('button', { name: /Dissertation.+En cours/ }).click()
  await expect(page.getByLabel('Notes de préparation')).toHaveValue(draft)
  await expect(page.getByRole('textbox', { name: 'Rédaction', exact: true })).toHaveValue(composition)
  await expect(page.getByLabel(/Temps restant/)).toBeVisible()

  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Terminer la composition' }).click()
  await expect(page.getByLabel('Note donnée par le professeur sur 20')).toBeVisible()
})

test('effectue les deux parties de l’oral et réécoute un audio local', async ({ page }) => {
  const title = 'Lecture témoin pour l’oral'
  await page.goto('/bibliotheque/nouveau?type=reading&objet=roman')
  await page.getByLabel('Titre de la fiche').fill(title)
  await page.getByLabel(/Extrait intégral/).fill('La fenêtre s’ouvre.\nLe jour éclaire la pièce.')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: title })).toBeVisible()

  await page.goto('/oral')
  await page.getByRole('button', { name: 'Simulateur', exact: true }).click()
  await page.getByRole('button', { name: 'Commencer la préparation' }).click()
  await expect(page.getByRole('heading', { name: 'Brouillon de préparation' })).toBeVisible()
  await page.getByRole('button', { name: 'Commencer la première partie' }).click()
  await expect(page.getByRole('heading', { name: 'Lecture, explication et grammaire' })).toBeVisible()
  await page.getByRole('button', { name: 'Autoriser le micro et enregistrer' }).click()
  await expect(page.getByText('Enregistrement en cours', { exact: true })).toBeVisible()
  // The recorder publishes a chunk every second.
  await page.waitForTimeout(1200)
  await page.getByRole('button', { name: 'Arrêter et sauvegarder' }).click()
  await expect(page.getByText(/enregistrement sauvegardé/i)).toBeVisible()

  await page.getByRole('button', { name: 'Passer à l’entretien' }).click()
  await expect(page.getByRole('heading', { name: 'Présentation et entretien' })).toBeVisible()
  page.once('dialog', (dialog) => dialog.accept())
  await page.getByRole('button', { name: 'Terminer la simulation' }).click()
  const player = page.locator('audio[aria-label="Réécouter la prestation"]')
  await expect(player).toBeVisible()
  await expect
    .poll(() => player.evaluate((audio) => (audio as HTMLAudioElement).readyState))
    .toBeGreaterThan(0)
  await player.evaluate((audio) => (audio as HTMLAudioElement).play())
  await expect
    .poll(() => player.evaluate((audio) => (audio as HTMLAudioElement).currentTime))
    .toBeGreaterThan(0)
})
