export default {
  '*.{ts,tsx,mts,cts,js,mjs,cjs}': ['eslint --fix --max-warnings=0', 'prettier --write'],
  '*.{json,md,yml,yaml,css}': ['prettier --write'],
};
