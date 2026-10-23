import { describe, expect, it } from 'vitest';
import { fitWithin, MAX_IMAGE_BYTES, MAX_SIDE, needsShrink } from '@/lib/images';

describe('preparo da imagem do comunicado', () => {
  it('reduz pelo lado maior, sem aumentar imagem pequena', () => {
    expect(fitWithin(4000, 3000)).toEqual({ width: MAX_SIDE, height: 1200 });
    expect(fitWithin(1000, 3200)).toEqual({ width: 500, height: MAX_SIDE });
    expect(fitWithin(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('envia como está só o que a API aceita, até 1 MB e 1600 px', () => {
    const png = { size: 200_000, type: 'image/png' };

    expect(needsShrink(png, 1200, 900)).toBe(false);
    expect(needsShrink({ ...png, size: MAX_IMAGE_BYTES + 1 }, 1200, 900)).toBe(true);
    expect(needsShrink(png, MAX_SIDE + 1, 900)).toBe(true);
    expect(needsShrink({ size: 200_000, type: 'image/heic' }, 1200, 900)).toBe(true);
    expect(needsShrink({ size: 200_000, type: 'image/gif' }, 100, 100)).toBe(true);
  });
});
