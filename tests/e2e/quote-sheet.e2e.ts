import { expect, test, type Locator, type Page } from '@playwright/test'

interface Citation {
  text: string
  speaker: string
  location: string
  context: string
}

const example = {
  first: {
    text: 'Premier extrait témoin.',
    speaker: 'Camille',
    location: 'Acte I, scène 1',
    context: 'Premier échange entre les personnages.',
  },
  second: {
    text: 'Deuxième extrait témoin.',
    speaker: 'Perdican',
    location: 'Acte II, scène 2',
    context: 'Réponse au début du dialogue.',
  },
  third: {
    text: 'Troisième extrait témoin.',
    speaker: 'Camille',
    location: 'Acte II, scène 3',
    context: 'Le dialogue reprend après une interruption.',
  },
  fourth: {
    text: 'Quatrième extrait témoin.',
    speaker: 'Perdican',
    location: 'Acte III, scène 1',
    context: 'Le personnage revient sur le désaccord.',
  },
} satisfies Record<string, Citation>

function citationCard(page: Page, text: string) {
  return page.getByRole('listitem').filter({ hasText: text })
}

async function fillCitation(form: Locator, citation: Citation) {
  await form.getByLabel(/^Texte de la citation(?: \d+)?$/).fill(citation.text)
  await form.getByLabel('Personnage', { exact: true }).fill(citation.speaker)
  await form.getByLabel('Emplacement', { exact: true }).fill(citation.location)
  await form.getByLabel('Contexte', { exact: true }).fill(citation.context)
}

async function expectCitation(page: Page, citation: Citation) {
  const card = citationCard(page, citation.text)
  await expect(card).toBeVisible()
  await expect(card).toContainText(citation.speaker)
  await expect(card).toContainText(citation.location)
  await expect(card).toContainText(citation.context)
  return card
}

test('saisit plusieurs citations et leurs repères puis les consulte dans la même fiche', async ({
  page,
}) => {
  await page.goto('/bibliotheque/nouveau?type=work&objet=theatre')
  await page.getByLabel('Titre de la fiche').fill('Œuvre témoin')
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Œuvre témoin', level: 1 })).toBeVisible()

  await page.goto('/bibliotheque/nouveau?type=quote')
  await page.getByLabel('Titre de la fiche').fill('Citations du parcours')
  await page.getByLabel('Œuvre de la fiche').selectOption({ label: 'Œuvre témoin' })
  await fillCitation(page.getByRole('group', { name: 'Citation 1', exact: true }), example.first)
  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await fillCitation(page.getByRole('group', { name: 'Citation 2', exact: true }), example.second)
  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await fillCitation(page.getByRole('group', { name: 'Citation 3', exact: true }), example.third)

  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Citations du parcours', level: 1 })).toBeVisible()
  await expect(page.getByRole('link', { name: /Œuvre témoin/ })).toBeVisible()
  await expect(page.getByRole('heading', { name: '3 citations dans cette fiche' })).toBeVisible()
  const sheet = new URL(page.url()).pathname

  await page.reload()
  for (const citation of [example.first, example.second, example.third]) {
    await expectCitation(page, citation)
  }

  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await fillCitation(page.getByRole('group', { name: 'Citation 4', exact: true }), example.fourth)
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  await expectCitation(page, example.fourth)
  await expect(page).toHaveURL(sheet)

  await page.goto('/bibliotheque?type=quote')
  await page.getByRole('searchbox', { name: 'Rechercher dans la bibliothèque' }).fill('quatrieme')
  const result = page.getByRole('link', { name: /Citations du parcours/ })
  await expect(result).toHaveAttribute('href', sheet)
  await result.click()
  await expect(page.getByRole('heading', { name: '4 citations dans cette fiche' })).toBeVisible()
  await expectCitation(page, example.fourth)
})

test('complète une fiche individuelle et modifie les citations sur place sur mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 430, height: 932 })
  await page.goto('/bibliotheque/nouveau?type=quote&objet=roman')
  await page.getByLabel('Titre de la fiche').fill('Ancienne citation')
  await fillCitation(page.getByRole('group', { name: 'Citation 1', exact: true }), example.first)
  await page.getByRole('button', { name: 'Créer la fiche', exact: true }).first().click()
  await expect(page.getByRole('heading', { name: 'Ancienne citation', level: 1 })).toBeVisible()
  const existingURL = page.url()

  await page.getByRole('button', { name: 'Ajouter une citation', exact: true }).click()
  await fillCitation(page.getByRole('group', { name: 'Citation 2', exact: true }), example.second)
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  const card = await expectCitation(page, example.second)
  await card.getByRole('button', { name: 'Modifier la citation', exact: true }).click()

  const revised = { ...example.second, context: 'Repère corrigé pour cette citation.' }
  await page.getByRole('textbox', { name: 'Contexte', exact: true }).fill(revised.context)
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  await expectCitation(page, revised)
  await expect(page).toHaveURL(existingURL)

  const firstCard = await expectCitation(page, example.first)
  await firstCard.getByRole('button', { name: 'Modifier la citation', exact: true }).click()
  const revisedFirst = { ...example.first, location: 'Acte I, scène 2' }
  await page.getByRole('textbox', { name: 'Emplacement', exact: true }).fill(revisedFirst.location)
  await page.getByRole('button', { name: 'Enregistrer la citation', exact: true }).click()
  await expectCitation(page, revisedFirst)

  await page.reload()
  await expectCitation(page, revisedFirst)
  await expectCitation(page, revised)
  await expect(page).toHaveURL(existingURL)
  expect(await page.locator('html').evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(430)
})
