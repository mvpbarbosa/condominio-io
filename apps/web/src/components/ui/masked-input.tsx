'use client';

import { type ComponentProps, useLayoutEffect, useRef } from 'react';
import { caretAfterMask, type Mask, significantCount } from '@/lib/masks';
import { Input } from './form';

// Campo com máscara: a tela recebe o valor já formatado, e quem corrige no meio do campo mantém o
// cursor no lugar em vez de ir para o fim a cada caractere.
export function MaskedInput({
  mask,
  value,
  onValueChange,
  ...props
}: Omit<ComponentProps<'input'>, 'value' | 'onChange'> & {
  mask: Mask;
  value: string;
  onValueChange: (value: string) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  const caret = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const input = ref.current;
    const position = caret.current;
    caret.current = undefined;
    if (position === undefined || !input || document.activeElement !== input) return;
    input.setSelectionRange(position, position);
  });

  return (
    <Input
      ref={ref}
      value={value}
      onChange={(event) => {
        const { value: typed, selectionStart } = event.target;
        const masked = mask(typed);
        caret.current =
          selectionStart !== null && selectionStart < typed.length
            ? caretAfterMask(masked, significantCount(typed.slice(0, selectionStart)))
            : undefined;
        onValueChange(masked);
      }}
      {...props}
    />
  );
}
