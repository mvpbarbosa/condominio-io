import { BlockNotFoundError, UnitBlockRequiredError } from '../../domain/errors';
import type { BlockRepository } from '../ports/block.repository';

// Condomínio com bloco não tem unidade sem bloco (ADR-0029), e o bloco escolhido precisa ser do
// mesmo condomínio, mesmo com id válido.
export async function assertBlockChoice(
  blocks: BlockRepository,
  condominiumId: string,
  blockId: string | undefined,
): Promise<void> {
  if (blockId) {
    if (!(await blocks.findByIdForCondominium(blockId, condominiumId))) {
      throw new BlockNotFoundError();
    }
    return;
  }
  if ((await blocks.countByCondominium(condominiumId)) > 0) {
    throw new UnitBlockRequiredError();
  }
}
