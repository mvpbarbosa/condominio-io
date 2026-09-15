# Changelog de migrations manuais

## 001_reservation_no_overlap.sql

Adiciona `EXCLUDE USING gist` na tabela `reservations` para impedir, no nível do
banco, que duas reservas ativas (PENDING/CONFIRMED) do mesmo espaço se sobreponham
no tempo. Necessário porque a aplicação sozinha (validação + lock Redis) não é
suficiente como garantia final sob concorrência real — ver RN-039/040 e
docs/01-domain-model.md §7.
