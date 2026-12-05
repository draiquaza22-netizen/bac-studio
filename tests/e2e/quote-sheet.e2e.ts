import { expect, test } from '@playwright/test'

test('crée une fiche avec plusieurs citations, liée à une œuvre, puis la complète après rechargement', async ({
  page,
}) => {
  await page.goto('/bibliotheque/nouveau?type=work&objet=roman')
  await page.getByLabel('Titre de la fiche').fill('Œuvre témoin')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Œuvre témoin', level: 1 })).toBeVisible()

  await page.goto('/bibliotheque/nouveau?type=quote')
  await page.getByLabel('Titre de la fiche').fill('Citations du parcours')
  await page.getByLabel('Œuvre de la fiche').selectOption({ label: 'Œuvre témoin' })
  await page.getByLabel('Texte de la citation', { exact: true }).fill('Une première citation.')
  const drafts = page.getByRole('heading', { name: 'Citations supplémentaires' }).locator('..')
  await drafts.getByRole('button', { name: 'Ajouter une citation' }).click()
  await page.getByLabel('Texte de la citation 2', { exact: true }).fill('Une deuxième citation.')
  await drafts.getByRole('button', { name: 'Ajouter une citation' }).click()
  await page.getByLabel('Texte de la citation 3', { exact: true }).fill('Une troisième citation.')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Citations du parcours', level: 1 })).toBeVisible()
  await expect(page.getByText('Une première citation.', { exact: true })).toBeVisible()
  await expect(page.getByText('Une deuxième citation.', { exact: true })).toBeVisible()
  await expect(page.getByText('Une troisième citation.', { exact: true })).toBeVisible()
  await expect(page.getByRole('link', { name: /Œuvre témoin/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: '3 citations dans cette fiche' })).toBeVisible()
  const sheet = new URL(page.url()).pathname

  await page.reload()
  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await page.getByLabel('Texte de la citation 4').fill('Une quatrième citation.')
  await page.getByRole('button', { name: 'Enregistrer et en ajouter une autre' }).click()
  await page.getByLabel('Texte de la citation 5').fill('Une cinquième citation.')
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  await expect(page.getByRole('heading', { name: '5 citations dans cette fiche' })).toBeVisible()

  await page.goto('/bibliotheque?type=quote')
  await page.getByRole('searchbox', { name: 'Rechercher dans la bibliothèque' }).fill('cinquieme')
  const result = page.getByRole('link', { name: /Citations du parcours/ })
  await expect(result).toHaveAttribute('href', sheet)
  await result.click()
  await page.getByRole('link', { name: 'Ouvrir la citation Une cinquième citation.' }).click()
  await expect(page.getByText('Une cinquième citation.', { exact: true }).last()).toBeVisible()
  await page.getByRole('link', { name: 'Retour à la fiche de citations' }).click()
  await expect(page.getByRole('heading', { name: '5 citations dans cette fiche' })).toBeVisible()
})

test('complète une ancienne fiche individuelle en conservant son texte et son adresse', async ({
  page,
}) => {
  await page.goto('/bibliotheque/nouveau?type=quote&objet=roman')
  await page.getByLabel('Titre de la fiche').fill('Ancienne citation')
  await page.getByLabel('Texte de la citation', { exact: true }).fill('Une citation existante.')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Ancienne citation', level: 1 })).toBeVisible()
  const existingURL = page.url()
  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await page.getByLabel('Texte de la citation 2').fill('Une nouvelle citation.')
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  await page.reload()
  await expect(page).toHaveURL(existingURL)
  await expect(page.getByText('Une citation existante.', { exact: true })).toBeVisible()
  await expect(page.getByText('Une nouvelle citation.', { exact: true })).toBeVisible()
})
