// Formulário longo: o erro pode estar fora da tela quando a pessoa clica no botão do fim. Leva até
// o primeiro campo marcado como inválido ou, sem campo marcado, até o alerta do formulário.
export function focusFirstError(form: Element): void {
  requestAnimationFrame(() => {
    const target =
      form.querySelector<HTMLElement>('[aria-invalid="true"]') ??
      form.querySelector<HTMLElement>('[role="alert"]');
    target?.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
    if (target instanceof HTMLInputElement) target.focus({ preventScroll: true });
  });
}
