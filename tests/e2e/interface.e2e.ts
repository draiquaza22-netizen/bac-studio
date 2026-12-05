import { expect, test } from '@playwright/test'

test('le thème sombre s’applique sans valider le formulaire et les préférences persistent', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/parametres')
  const name = page.getByRole('textbox', { name: 'Prénom ou nom affiché' })
  await name.fill('Camille')
  await page.getByRole('checkbox', { name: 'Agrandir les textes' }).check()
  await page.getByRole('button', { name: 'Enregistrer les préférences' }).click()
  await expect(page.getByText('Préférences enregistrées.')).toBeVisible()

  await page.getByRole('button', { name: 'Sombre', exact: true }).click()
  const root = page.locator('html')
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await expect(root).toHaveCSS('background-color', 'rgb(20, 29, 24)')
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#141d18')
  await expect(page.getByRole('button', { name: 'Sombre', exact: true })).toBeEnabled()

  await page.reload()
  await expect(root).toHaveCSS('color-scheme', 'dark')
  await expect(root).toHaveAttribute('data-text', 'large')
  await expect(name).toHaveValue('Camille')
  await expect(page.getByRole('button', { name: 'Sombre', exact: true })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
})

test.describe('interface mobile', () => {
  test.use({ viewport: { width: 430, height: 932 }, hasTouch: true })

  test('le thème automatique suit le téléphone et le mode clair le remplace', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' })
    await page.goto('/parametres')
    const root = page.locator('html')
    await expect(root).toHaveCSS('color-scheme', 'dark')
    await page.getByRole('button', { name: 'Clair', exact: true }).tap()
    await expect(root).toHaveCSS('color-scheme', 'light')
    await expect(root).toHaveCSS('background-color', 'rgb(247, 248, 245)')
    await page.getByRole('button', { name: 'Automatique', exact: true }).tap()
    await expect(root).toHaveCSS('color-scheme', 'dark')
    await expect(page.getByRole('button', { name: 'Automatique', exact: true })).toBeEnabled()
    await page.emulateMedia({ colorScheme: 'light' })
    await expect(root).toHaveCSS('color-scheme', 'light')
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#f7f8f5')
  })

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
