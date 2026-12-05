import { readFile } from 'node:fs/promises'
import { expect, test } from '@playwright/test'

function pdfFixture() {
  const stream = 'BT /F1 14 Tf 50 700 Td (Document de test Bac Studio) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + Buffer.byteLength(stream) + ' >>\nstream\n' + stream + '\nendstream',
  ]
  let contents = '%PDF-1.4\n'
  const offsets = [0]
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(contents))
    contents += index + 1 + ' 0 obj\n' + object + '\nendobj\n'
  }
  const xref = Buffer.byteLength(contents)
  contents += 'xref\n0 ' + offsets.length + '\n0000000000 65535 f \n'
  for (const offset of offsets.slice(1)) contents += String(offset).padStart(10, '0') + ' 00000 n \n'
  contents += 'trailer\n<< /Size ' + offsets.length + ' /Root 1 0 R >>\nstartxref\n' + xref + '\n%%EOF'
  return Buffer.from(contents)
}

test('importe un PDF relu puis restaure la fiche et le fichier dans un nouvel espace', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  await page.goto('/importer')
  await expect(page.getByRole('heading', { level: 1, name: 'Importer un cours' })).toBeVisible()
  await page
    .locator('input[type=file]')
    .setInputFiles({ name: 'cours-test.pdf', mimeType: 'application/pdf', buffer: pdfFixture() })
  await expect(page.getByText('Document de test Bac Studio', { exact: true })).toBeVisible()
  await page.getByRole('checkbox').check()
  await page.getByRole('button', { name: /enregistrer|créer la fiche/i }).click()
  await expect(page.getByRole('heading', { name: 'Fiche enregistrée' })).toBeVisible()

  await page.goto('/sauvegardes')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: /Sauvegarde complète/ }).click()
  const file = await downloadPromise
  const destination = testInfo.outputPath(file.suggestedFilename())
  await file.saveAs(destination)

  const restored = await browser.newContext({ baseURL })
  try {
    const other = await restored.newPage()
    await other.goto('/sauvegardes')
    await other.locator('input[type=file]').setInputFiles(destination)
    await expect(other.getByText(/1 fiche et 1 fichier/)).toBeVisible()
    await other.getByRole('button', { name: 'Restaurer ces données' }).click()
    await expect(other.getByText(/Restauration terminée/)).toBeVisible()
    await other.keyboard.press('Control+k')
    const search = other.getByRole('dialog', { name: 'Recherche globale' })
    await search.getByRole('searchbox').fill('cours-test')
    await search.getByRole('link', { name: /cours-test/ }).click()
    const originalDownload = other.waitForEvent('download')
    await other.getByRole('button', { name: 'cours-test.pdf', exact: true }).click()
    const original = await originalDownload
    expect(await readFile(await original.path())).toEqual(pdfFixture())
    await other.getByRole('button', { name: 'Supprimer le fichier original' }).click()
    await other.getByRole('button', { name: 'Confirmer la suppression' }).click()
    await expect(other.getByRole('button', { name: 'cours-test.pdf', exact: true })).not.toBeVisible()
    await expect(other.getByText('[Page 1] Document de test Bac Studio', { exact: true })).toBeVisible()
  } finally {
    await restored.close()
  }
})
