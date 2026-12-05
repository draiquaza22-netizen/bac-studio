import { expect, test } from '@playwright/test'

test('planifie une indisponibilité, navigue au clavier et retrouve l’échéance après rechargement', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await page.goto('/calendrier')
  await expect(page.getByRole('heading', { name: 'Calendrier', level: 1 })).toBeVisible()

  const currentDay = page.locator('.exam-calendar-grid button[aria-current="date"]')
  await currentDay.focus()
  await page.keyboard.press('ArrowRight')
  const selectedDay = page.locator('.exam-calendar-grid button[aria-pressed="true"]')
  await expect(selectedDay).toBeFocused()
  await expect(selectedDay).not.toHaveAttribute('aria-current', 'date')
  await page.getByRole('button', { name: 'Aujourd’hui', exact: true }).click()
  await expect(currentDay).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Ajouter une échéance', exact: true }).click()
  await page.getByLabel('Titre', { exact: true }).fill('Période indisponible')
  await page.getByRole('combobox', { name: 'Catégorie', exact: true }).selectOption('unavailable')
  await page.getByRole('button', { name: 'Enregistrer l’échéance', exact: true }).click()
  await expect(page.getByRole('button', { name: /Période indisponible/ })).toBeVisible()
  await page.reload()
  await expect(page.getByRole('button', { name: /Période indisponible/ })).toBeVisible()
  await expect
    .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
    .toBeLessThanOrEqual(430)
})
