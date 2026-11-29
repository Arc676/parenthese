// Nomi dei legami di parentela in italiano.
import { isHalfSibling, isStepSibling, kinshipFacts } from './facts.js'

const g = (sex, male, female, neutral) =>
  sex === 'male' ? male : sex === 'female' ? female : neutral

function ancestor(n, sex) {
  if (n === 1) return g(sex, 'Padre', 'Madre', 'Genitore')
  if (n === 2) return g(sex, 'Nonno', 'Nonna', 'Nonno/a')
  if (n === 3) return g(sex, 'Bisnonno', 'Bisnonna', 'Bisnonno/a')
  if (n === 4) return g(sex, 'Trisavolo', 'Trisavola', 'Ascendente diretto')
  return `${g(sex, 'Antenato', 'Antenata', 'Antenato/a')} di ${n - 1}ª generazione`
}

function descendant(n, sex) {
  if (n === 1) return g(sex, 'Figlio', 'Figlia', 'Figlio/a')
  if (n === 2) return g(sex, 'Nipote', 'Nipote', 'Nipote')
  if (n === 3) return g(sex, 'Pronipote', 'Pronipote', 'Pronipote')
  return `Discendente di ${n - 1}ª generazione`
}

function cousinDegree(n) {
  const names = ['primo', 'secondo', 'terzo', 'quarto', 'quinto', 'sesto']
  return names[n - 1] || `${n}º`
}

export default function nameIt(path) {
  const { ups, downs, hasSpouse, sex } = kinshipFacts(path)

  if (hasSpouse && ups === 0 && downs === 0) {
    return g(sex, 'Compagno', 'Compagna', 'Compagno/a')
  }

  if (isHalfSibling(path)) {
    return g(
      sex,
      'Fratellastro',
      'Sorellastra',
      'Fratellastro/Sorellastra',
    )
  }

  if (isStepSibling(path)) {
    return g(
      sex,
      'Fratello acquisito',
      'Sorella acquisita',
      'Fratello/Sorella acquisito/a',
    )
  }

  if (hasSpouse) {
    const spouseFirst = path.steps[0].move === 'spouse'

    if (ups === 1 && downs === 0) {
      return spouseFirst
        ? g(sex, 'Suocero', 'Suocera', 'Suocero/a')
        : g(sex, 'Patrigno', 'Matrigna', 'Genitore acquisito')
    }

    if (ups === 0 && downs === 1) {
      return spouseFirst
        ? g(sex, 'Figliastro', 'Figliastra', 'Figliastro/a')
        : g(sex, 'Genero', 'Nuora', 'Genero/Nuora')
    }

    if (ups === 1 && downs === 1) {
      return g(sex, 'Cognato', 'Cognata', 'Cognato/a')
    }
  }

  let label

  if (downs === 0 && ups > 0) {
    label = ancestor(ups, sex)
  } else if (ups === 0 && downs > 0) {
    label = descendant(downs, sex)
  } else if (ups === 1 && downs === 1) {
    label = g(sex, 'Fratello', 'Sorella', 'Fratello/Sorella')
  } else if (downs === 1) {
    if (ups === 2) {
      label = g(sex, 'Zio', 'Zia', 'Zio/a')
    } else {
      label = g(sex, 'Prozio', 'Prozia', 'Prozio/a')
    }
  } else if (ups === 1) {
    label = downs === 2 ? 'Nipote' : 'Pronipote'
  } else {
    const degree = Math.min(ups, downs) - 1
    const removed = Math.abs(ups - downs)
    if (removed === 0) {
      label = `${g(sex, 'Cugino', 'Cugina', 'Cugino/a')} di ${cousinDegree(degree)} grado`
    } else {
      label = g(sex, 'Procugino', 'Procugina', 'Procugino/a')
    }
  }

  return hasSpouse ? `${label} ${g(sex, 'acquisito', 'acquisita', 'acquisito/a')}` : label
}
