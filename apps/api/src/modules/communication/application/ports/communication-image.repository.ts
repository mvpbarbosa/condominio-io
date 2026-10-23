import type { CommunicationImage } from '../../domain/entities/communication-image';

export const COMMUNICATION_IMAGE_REPOSITORY = Symbol('CommunicationImageRepository');

export interface CommunicationImageRepository {
  // Trava de transação por comunicado: dois envios ao mesmo tempo não passam juntos do limite.
  lockCommunication(communicationId: string): Promise<void>;
  countForCommunication(communicationId: string): Promise<number>;
  // Na ordem em que foram anexadas.
  findForCommunication(communicationId: string): Promise<CommunicationImage[]>;
  save(image: CommunicationImage): Promise<void>;
  // Falso quando a imagem não é deste comunicado.
  delete(imageId: string, communicationId: string): Promise<boolean>;
}
