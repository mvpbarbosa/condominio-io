import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../../core/database/prisma.service';
import type { BlockRepository } from '../../application/ports/block.repository';
import type { Block } from '../../domain/entities/block';
import { toBlock } from '../persistence-mappers/condominium.mappers';

@Injectable()
export class PrismaBlockRepository implements BlockRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByIdForCondominium(id: string, condominiumId: string): Promise<Block | null> {
    const row = await this.prisma.client().block.findFirst({ where: { id, condominiumId } });
    return row ? toBlock(row) : null;
  }

  async findByCondominium(condominiumId: string): Promise<Block[]> {
    const rows = await this.prisma.client().block.findMany({
      where: { condominiumId },
      orderBy: { name: 'asc' },
    });
    return rows.map(toBlock);
  }

  countByCondominium(condominiumId: string): Promise<number> {
    return this.prisma.client().block.count({ where: { condominiumId } });
  }

  async existsWithName(condominiumId: string, name: string): Promise<boolean> {
    const found = await this.prisma.client().block.findFirst({
      where: { condominiumId, name },
      select: { id: true },
    });
    return found !== null;
  }

  async save(block: Block): Promise<void> {
    await this.prisma.client().block.upsert({
      where: { id: block.id },
      create: { id: block.id, condominiumId: block.condominiumId, name: block.name },
      update: { name: block.name },
    });
  }
}
