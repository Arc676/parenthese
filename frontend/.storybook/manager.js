import { addons } from 'storybook/manager-api'
import { parenthese } from './theme.js'

addons.setConfig({
  theme: parenthese({
    brandTitle: 'Parenthèse design system',
    brandImage: './brand/parenthese-logo.svg',
    brandUrl: 'https://github.com/IliesAllali/parenthese',
    brandTarget: '_blank',
  }),
  sidebar: { showRoots: true },
})

const title = document.querySelector('title')
if (title) new MutationObserver(() => {
  if (document.title.endsWith('Storybook')) document.title = document.title.replace(/Storybook$/, 'Parenthèse')
}).observe(title, { childList: true })
