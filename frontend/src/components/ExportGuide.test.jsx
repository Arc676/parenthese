import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import ExportGuide from './ExportGuide.jsx'
import { exportGuides } from '../utils/exportGuides.js'

const guide = (id) => exportGuides().find((item) => item.id === id)

describe('guides d’export, sans et avec les photos', () => {
  it('chaque logiciel a ses deux chemins', () => {
    for (const item of exportGuides()) {
      expect(item.without.steps.length).toBeGreaterThan(0)
      expect(item.with.steps?.length || item.with.text).toBeTruthy()
    }
  })

  it('MyHeritage avec les photos passe par Family Tree Builder et un zip', () => {
    const html = renderToStaticMarkup(<ExportGuide path={guide('myheritage').with} />)
    expect(html.match(/<li>/g)).toHaveLength(4)
    expect(html).toContain('Family Tree Builder')
    expect(html).toContain('Les photos arrivent avec le zip.')
  })

  it('Ancestry, FamilySearch et Geneanet disent qu’il n’y a pas de chemin avec les photos', () => {
    for (const id of ['ancestry', 'familysearch', 'geneanet']) {
      const html = renderToStaticMarkup(<ExportGuide path={guide(id).with} />)
      expect(html).not.toContain('<ol>')
      expect(html).toContain('export-guide-text')
    }
  })
})
