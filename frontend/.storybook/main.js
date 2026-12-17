import { fileURLToPath } from 'node:url'

const repo = fileURLToPath(new URL('../..', import.meta.url))

export default {
  stories: ['../src/ui/**/*.mdx', '../src/ui/**/*.stories.@(js|jsx)'],
  addons: [
    '@storybook/addon-docs',
    '@storybook/addon-a11y',
    'storybook-addon-pseudo-states',
    { name: '@storybook/addon-mcp', options: { toolsets: { dev: true, docs: true } } },
  ],
  framework: '@storybook/react-vite',
  staticDirs: [{ from: '../src/assets', to: '/brand' }, { from: '../src/styles/tokens.css', to: '/brand/tokens.css' }],
  features: { componentsManifest: true, experimentalDocgenServer: true },
  core: { disableTelemetry: true },
  viteFinal: (config) => ({ ...config, server: { ...config.server, fs: { ...config.server?.fs, allow: [...(config.server?.fs?.allow ?? []), repo] } } }),
}
