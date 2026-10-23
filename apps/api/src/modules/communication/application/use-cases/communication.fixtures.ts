import type { Page, PageRequest } from '../../../../core/pagination/page';
import { toPage } from '../../../../core/pagination/page';
import { type Audience, Communication } from '../../domain/entities/communication';
import type { CommunicationImage } from '../../domain/entities/communication-image';
import type { AudienceDirectory } from '../ports/audience-directory';
import type { CommunicationImageRepository } from '../ports/communication-image.repository';
import type {
  AudienceReach,
  CommunicationFilter,
  CommunicationRepository,
} from '../ports/communication.repository';

export const NOW = new Date('2026-09-29T12:00:00Z');

export class InMemoryCommunicationRepository implements CommunicationRepository {
  lastFilter?: CommunicationFilter;

  constructor(readonly items: Communication[] = []) {}

  findByIdForCondominium(id: string, condominiumId: string): Promise<Communication | null> {
    return Promise.resolve(
      this.items.find((item) => item.id === id && item.condominiumId === condominiumId) ?? null,
    );
  }

  findPage(filter: CommunicationFilter, page: PageRequest): Promise<Page<Communication>> {
    this.lastFilter = filter;
    return Promise.resolve(toPage(this.items, this.items.length, page));
  }

  save(communication: Communication): Promise<void> {
    if (!this.items.includes(communication)) this.items.push(communication);
    return Promise.resolve();
  }
}

export class FakeAudienceDirectory implements AudienceDirectory {
  constructor(
    private readonly exists = true,
    private readonly reach: AudienceReach = { userId: 'user-9', unitIds: ['unit-1'], blockIds: [] },
  ) {}

  targetsExist(): Promise<boolean> {
    return Promise.resolve(this.exists);
  }

  reachOf(): Promise<AudienceReach> {
    return Promise.resolve(this.reach);
  }
}

export class InMemoryCommunicationImageRepository implements CommunicationImageRepository {
  readonly items: CommunicationImage[] = [];
  readonly locks: string[] = [];

  lockCommunication(communicationId: string): Promise<void> {
    this.locks.push(communicationId);
    return Promise.resolve();
  }

  countForCommunication(communicationId: string): Promise<number> {
    return Promise.resolve(
      this.items.filter((item) => item.communicationId === communicationId).length,
    );
  }

  findForCommunication(communicationId: string): Promise<CommunicationImage[]> {
    return Promise.resolve(this.items.filter((item) => item.communicationId === communicationId));
  }

  save(image: CommunicationImage): Promise<void> {
    this.items.push(image);
    return Promise.resolve();
  }

  delete(imageId: string, communicationId: string): Promise<boolean> {
    const index = this.items.findIndex(
      (item) => item.id === imageId && item.communicationId === communicationId,
    );
    if (index < 0) return Promise.resolve(false);
    this.items.splice(index, 1);
    return Promise.resolve(true);
  }
}

export function communication(audiences: Audience[], published: boolean): Communication {
  const item = Communication.draft({
    condominiumId: 'cond-1',
    title: 'Aviso',
    body: 'Texto',
    audiences,
    createdBy: 'user-1',
    now: NOW,
  });
  if (published) {
    item.publish(NOW);
    item.pullDomainEvents();
  }
  return item;
}

// Cabeçalhos mínimos de cada formato, o bastante para a checagem de assinatura.
export const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0]);
export const JPEG_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0x10]);
export const WEBP_BYTES = new TextEncoder().encode('RIFF\u0000\u0000\u0000\u0000WEBPVP8 ');
