const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  js.configs.recommended,
  {
    files: ['**/*.mjs'],
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: globals.node },
  },
  {
    // What an extension may use: the language, and what a closed worker has. Neither the page
    // nor the network.
    files: ['extensions/*/extension.mjs', 'modele*/extension.mjs'],
    languageOptions: {
      globals: {
        ...Object.fromEntries(Object.keys(globals.node).map((nom) => [nom, 'off'])),
        ...Object.fromEntries(
          [
            ...['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance'],
            ...['console', 'TextEncoder', 'TextDecoder', 'crypto', 'structuredClone'],
          ].map((nom) => [nom, 'readonly']),
        ),
      },
    },
  },
  {
    files: ['*.config.js', '.validate-branch-namerc.js'],
    languageOptions: { sourceType: 'commonjs', globals: globals.node },
  },
];
