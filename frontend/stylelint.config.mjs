export default {
  plugins: ['stylelint-declaration-strict-value'],
  rules: {
    'scale-unlimited/declaration-strict-value': [
      ['/color$/', 'fill', 'stroke', 'font-size', '/radius$/', 'box-shadow', 'text-shadow'],
      {
        severity: 'warning',
        ignoreFunctions: false,
        expandShorthand: true,
        disableFix: true,
        ignoreValues: ['currentColor', 'transparent', 'inherit', 'initial', 'unset', 'none', '0'],
        message: 'Use a design token, var(--pz-*), for "${value}" of "${property}": node design-system/audit.mjs --check names the closest one',
      },
    ],
  },
}
