import { expect, test } from '@playwright/test'

test('le thème sombre et la taille de texte persistent après rechargement', async ({ page }) => {
  await page.goto('/parametres')
  await page.getByRole('button', { name: 'Sombre', exact: true }).click()
  await page.getByRole('checkbox', { name: 'Agrandir les textes' }).check()
  await page.getByRole('button', { name: 'Enregistrer les préférences' }).click()
  await expect(page.getByText('Préférences enregistrées.')).toBeVisible()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveAttribute('data-text', 'large')
  await expect(page.getByRole('button', { name: 'Sombre', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test.describe('interface mobile', () => {
  test.use({ viewport: { width: 430, height: 932 }, hasTouch: true })

  test('navigation, paramètres et absence de débordement horizontal', async ({ page }) => {
    await page.goto('/')
    const navigation = page.getByRole('navigation', { name: 'Navigation mobile' })
    await expect(navigation).toBeVisible()
    await navigation.getByRole('link', { name: 'Bibliothèque' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Bibliothèque' })).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(430)
    await navigation.getByRole('button', { name: 'Plus' }).click()
    await page
      .getByRole('dialog', { name: 'Navigation' })
      .getByRole('link', { name: 'Paramètres' })
      .click()
    await expect(page.getByRole('heading', { level: 1, name: 'Paramètres' })).toBeVisible()
    await expect
      .poll(() => page.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(430)
  })
})
