import { expect, test, type Page } from '@playwright/test'

const readingTitle = 'Étude du passage témoin'
const quoteTitle = 'Phrase repère du test'
const excerpt = 'La barque avance sans bruit.'
const source = [excerpt, 'Elle rejoint le moulin.', 'Un témoin ferme la porte.'].join('\n')

async function openForm(page: Page, type: string, title: string) {
  await page.goto('/bibliotheque/nouveau?type=' + type + '&objet=roman')
  await page.getByLabel('Titre de la fiche').fill(title)
}

async function create(page: Page, title: string) {
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: title, exact: true })).toBeVisible()
  await expect(page).toHaveURL(/\/bibliotheque\/[\da-f-]{36}$/)
  return new URL(page.url()).pathname
}

async function relate(page: Page, title: string) {
  const selector = page.getByLabel('Relier une fiche')
  const option = selector.getByRole('option', { name: new RegExp(title) })
  const value = await option.getAttribute('value')
  expect(value).toBeTruthy()
  await selector.selectOption(value!)
  await page.getByRole('button', { name: 'Associer' }).click()
}

async function createQuote(page: Page, title = quoteTitle) {
  await openForm(page, 'quote', title)
  await page.getByLabel('Texte de la citation').fill(excerpt)
  await page.getByText('Détails et vérification', { exact: true }).click()
  await page.getByLabel('Texte source à comparer').fill(source)
  await page.getByRole('button', { name: 'Chercher la citation dans la source' }).click()
  await expect(page.getByText('Vérifiée', { exact: true })).toBeVisible()
  return create(page, title)
}

test('remplit la bibliothèque sans contenu initial, relie ses fiches et retrouve une citation', async ({
  page,
}) => {
  await page.goto('/bibliotheque')
  await expect(page.getByRole('heading', { level: 1, name: 'Bibliothèque' })).toBeVisible()
  await expect(page.getByText(/Aucune fiche/).first()).toBeVisible()

  await openForm(page, 'movement', 'Courant témoin')
  await create(page, 'Courant témoin')
  await openForm(page, 'author', 'Camille Étude')
  await relate(page, 'Courant témoin')
  await create(page, 'Camille Étude')
  await expect(page.getByRole('link', { name: /Courant témoin/ })).toBeVisible()

  await openForm(page, 'work', 'Édition témoin')
  await relate(page, 'Camille Étude')
  await create(page, 'Édition témoin')
  await expect(page.getByRole('link', { name: /Camille Étude/ })).toBeVisible()

  await openForm(page, 'character', 'Personnage témoin')
  await relate(page, 'Édition témoin')
  await create(page, 'Personnage témoin')

  await openForm(page, 'reading', readingTitle)
  await page.getByLabel(/Extrait intégral/).fill(source)
  await page
    .getByLabel('Problématique', { exact: true })
    .fill('Comment le passage construit-il une attente ?')
  await relate(page, 'Édition témoin')
  const addMovement = page.getByRole('button', { name: 'Ajouter', exact: true })
  await addMovement.click()
  await addMovement.click()
  for (const [index, title] of ['Départ', 'Arrivée'].entries()) {
    await page.getByLabel('Titre du mouvement').nth(index).fill(title)
    await page
      .getByLabel('Ligne de début')
      .nth(index)
      .fill(String(index + 1))
    await page
      .getByLabel('Ligne de fin')
      .nth(index)
      .fill(index === 0 ? '1' : '3')
  }
  await page.getByRole('button', { name: 'Annoter', exact: true }).click()
  const line = page.getByRole('region', { name: 'Texte original' }).locator('[data-reading-offset="0"]')
  await line.scrollIntoViewIfNeeded()
  await line.evaluate((element) => {
    const range = document.createRange()
    range.selectNodeContents(element)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
  })
  await page.getByRole('button', { name: 'Annoter la sélection' }).click()
  await expect(page.getByText('Passage ajouté au tableau d’analyse.')).toBeVisible()
  await page.getByLabel('Procédés', { exact: true }).fill('Présent de narration')
  await page
    .getByLabel('Interprétation', { exact: true })
    .fill('Le présent rend le déplacement immédiat.')
  const readingPath = await create(page, readingTitle)
  await expect(page.getByRole('button', { name: excerpt, exact: true }).first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('Le présent rend le déplacement immédiat.').first()).toBeVisible()

  await openForm(page, 'quote', quoteTitle)
  await page.getByLabel('Texte de la citation').fill(excerpt)
  await relate(page, 'Personnage témoin')
  const recordId = readingPath.split('/').pop()!
  await page.getByText('Détails et vérification', { exact: true }).click()
  await page.getByLabel('Document de référence').selectOption(recordId)
  await page.getByRole('button', { name: 'Chercher la citation dans la source' }).click()
  await expect(page.getByText('Vérifiée', { exact: true })).toBeVisible()
  await create(page, quoteTitle)
  await expect(page.getByRole('link', { name: /Personnage témoin/ })).toBeVisible()

  await page.keyboard.press('Control+k')
  const search = page.getByRole('dialog', { name: 'Recherche globale' })
  await search.getByRole('searchbox').fill('edition temoin')
  await search.getByRole('link', { name: /Édition témoin/ }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Édition témoin' })).toBeVisible()
  await expect(search).not.toBeVisible()

  await page.goto('/ecrit')
  await page.getByRole('button', { name: 'Plans', exact: true }).click()
  await page.getByRole('button', { name: 'Nouveau plan', exact: true }).click()
  await page.getByLabel('Titre du plan').fill('Plan témoin')
  await page.getByRole('button', { name: 'Ajouter une partie' }).click()
  await page.getByLabel('Titre de la partie').fill('Le déplacement dans le passage')
  await page.getByRole('button', { name: 'Ajouter une sous-partie' }).click()
  await page.getByLabel('Titre de la sous-partie').fill('Le rythme du récit')
  const citation = page.getByRole('checkbox', { name: new RegExp(quoteTitle) })
  if (!(await citation.isVisible())) await page.getByText(/^Connaissances associées/).click()
  await citation.check()
  await page.getByRole('button', { name: 'Enregistrer le plan' }).click()
  await page.getByRole('button', { name: /Plan témoin/ }).click()
  await expect(page.getByLabel('Titre de la sous-partie')).toHaveValue('Le rythme du récit')
  if (!(await citation.isVisible())) await page.getByText(/^Connaissances associées/).click()
  await expect(citation).toBeChecked()
})

test('relit et modifie hors connexion, puis termine une révision persistante', async ({
  page,
  context,
}) => {
  const quotePath = await createQuote(page)
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
  })
  await page.reload()
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true)
  await context.setOffline(true)

  await page.reload()
  await expect(page.getByRole('heading', { level: 1, name: quoteTitle })).toBeVisible()
  await page.getByRole('button', { name: 'Modifier', exact: true }).click()
  const updatedTitle = 'Phrase du test hors connexion'
  await page.getByLabel('Titre de la fiche').fill(updatedTitle)
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).first().click()
  await expect(page.getByRole('heading', { level: 1, name: updatedTitle })).toBeVisible()
  await page.reload()
  await expect(page).toHaveURL(quotePath)
  await expect(page.getByRole('heading', { level: 1, name: updatedTitle })).toBeVisible()

  await page.goto('/revisions')
  await page.getByLabel('Type d’exercice').selectOption('quote')
  await page.getByRole('button', { name: 'Commencer la session' }).click()
  await page.getByLabel('Ta réponse').fill(excerpt)
  await page.getByRole('button', { name: 'Voir la correction' }).click()
  await expect(page.getByRole('heading', { name: 'Bonne réponse' })).toBeVisible()
  await page.getByRole('button', { name: 'Bien', exact: true }).click()
  await expect(page.getByRole('heading', { name: 'Session enregistrée' })).toBeVisible()
  await page.getByRole('link', { name: 'Voir mes statistiques' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Statistiques' })).toBeVisible()
  await expect(page.getByText('100 %', { exact: true }).first()).toBeVisible()
  await page.reload()
  await expect(page.getByText('100 %', { exact: true }).first()).toBeVisible()
})
