import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { CommunicationImageRepository } from '../../application/ports/communication-image.repository';
import { CommunicationImage, type ImageType } from '../../domain/entities/communication-image';

export function communicationImagesLockKey(communicationId: string): string {
  return `communication-images:${communicationId}`;
}

interface ImageRow {
  id: string;
  communicationId: string;
  contentType: string;
  data: string;
  sizeBytes: number;
  createdAt: Date;
}

function toImage(row: ImageRow): CommunicationImage {
  return CommunicationImage.restore(row.id, {
    communicationId: row.communicationId,
    contentType: row.contentType as ImageType,
    data: row.data,
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt,
  });
}

@Injectable()
export class PrismaCommunicationImageRepository implements CommunicationImageRepository {
  constructor(private readonly prisma: PrismaService) {}

  // Como a trava de reserva do ADR-0018: solta no commit ou no rollback.
  async lockCommunication(communicationId: string): Promise<void> {
    await this.prisma.client()
      .$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${communicationImagesLockKey(communicationId)}, 0))`;
  }

  countForCommunication(communicationId: string): Promise<number> {
    return this.prisma.client().communicationImage.count({ where: { communicationId } });
  }

  async findForCommunication(communicationId: string): Promise<CommunicationImage[]> {
    const rows = await this.prisma.client().communicationImage.findMany({
      where: { communicationId },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    });
    return rows.map(toImage);
  }

  async save(image: CommunicationImage): Promise<void> {
    await this.prisma.client().communicationImage.create({
      data: {
        id: image.id,
        communicationId: image.communicationId,
        contentType: image.contentType,
        data: image.data,
        sizeBytes: image.sizeBytes,
        createdAt: image.createdAt,
      },
    });
  }

  async delete(imageId: string, communicationId: string): Promise<boolean> {
    const result = await this.prisma.client().communicationImage.deleteMany({
      where: { id: imageId, communicationId },
    });
    return result.count > 0;
  }
}
