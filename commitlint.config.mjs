// Conventional Commits — ver docs/08-engineering-workflow.md
const AI_ATTRIBUTION = [/co-authored-by:.*(claude|anthropic)/i, /generated with \[?claude code/i];

export default {
  extends: ['@commitlint/config-conventional'],
  plugins: [
    {
      rules: {
        'no-ai-attribution': ({ raw }) => [
          !AI_ATTRIBUTION.some((pattern) => pattern.test(raw ?? '')),
          'commits não podem conter autoria ou co-autoria do Claude',
        ],
      },
    },
  ],
  rules: {
    'type-enum': [
      2,
      'always',
      [
        'feat',
        'fix',
        'docs',
        'style',
        'refactor',
        'perf',
        'test',
        'build',
        'ci',
        'chore',
        'revert',
      ],
    ],
    'scope-case': [2, 'always', 'kebab-case'],
    'subject-case': [0],
    'body-max-line-length': [1, 'always', 100],
    'no-ai-attribution': [2, 'always'],
  },
};
