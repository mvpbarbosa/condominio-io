import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Com os arquivos em paralelo e o cache frio, a primeira renderização passa de 1 s (o padrão).
configure({ asyncUtilTimeout: 5_000 });

afterEach(() => {
  cleanup();
});
