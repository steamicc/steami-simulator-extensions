// Commit messages: `type(scope): Capitalized description ending with a period.`
// The header holds at most 78 characters. Pull requests are squash-merged, so
// the same rules apply to their title (.github/workflows/pr-title.yml).
module.exports = {
  extends: ['@commitlint/config-conventional'],
  parserPreset: { parserOpts: { issuePrefixes: ['#'] } },
  rules: {
    'subject-case': [2, 'always', ['sentence-case']],
    'subject-full-stop': [2, 'always', '.'],
    'header-max-length': [2, 'always', 78],
    'scope-enum': [
      2,
      'always',
      [
        // The devices of extensions/.
        'accelerometer',
        'env-sensor',
        'haptic',
        'line-sensor',
        'moisture-sensor',
        'ph-sensor',
        'power',
        'radio',
        'relay',
        'rgb-strip',
        'servo',
        'solar-sensor',
        'sonar-sensor',
        'telephone',
        'ultrasonic-sensor',
        'xiaomi',
        // Areas of the repository.
        'ci',
        'deps',
        'docs',
        'hooks',
        'interface',
        'modele',
        'readme',
        'scripts',
        'tests',
        'tutoriel',
      ],
    ],
    // The types of the pull request title check (scripts/check-pr-title.sh).
    'type-enum': [
      2,
      'always',
      [
        ...['build', 'chore', 'ci', 'docs', 'feat', 'fix'],
        ...['perf', 'refactor', 'revert', 'style', 'test'],
      ],
    ],
    'body-max-line-length': [1, 'always', 100],
  },
};
