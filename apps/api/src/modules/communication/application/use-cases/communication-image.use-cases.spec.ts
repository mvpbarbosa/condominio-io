import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../identity/application/use-cases/identity.fixtures';
import { ImmediateTransactionRunner } from '../../../identity/application/use-cases/invitation.fixtures';
import { AudienceScope } from '../../domain/entities/communication';
import {
  CommunicationImage,
  MAX_IMAGE_BYTES,
  MAX_IMAGES_PER_COMMUNICATION,
} from '../../domain/entities/communication-image';
import {
  CommunicationAlreadyPublishedError,
  CommunicationImageInvalidError,
  CommunicationImageLimitError,
  CommunicationImageNotFoundError,
  CommunicationNotFoundError,
} from '../../domain/errors';
import {
  communication,
  FakeAudienceDirectory,
  InMemoryCommunicationImageRepository,
  InMemoryCommunicationRepository,
  JPEG_BYTES,
  NOW,
  PNG_BYTES,
  WEBP_BYTES,
} from './communication.fixtures';
import {
  AddCommunicationImageUseCase,
  ListCommunicationImagesUseCase,
  RemoveCommunicationImageUseCase,
} from './communication-image.use-cases';
import { GetCommunicationUseCase } from './communication.use-cases';

describe('CommunicationImage', () => {
  it('aceita JPEG, PNG e WebP e guarda o arquivo em base64', () => {
    for (const [contentType, bytes] of [
      ['image/jpeg', JPEG_BYTES],
      ['image/png', PNG_BYTES],
      ['image/webp; charset=binary', WEBP_BYTES],
    ] as const) {
      const image = CommunicationImage.create({
        communicationId: 'c1',
        contentType,
        bytes,
        now: NOW,
      });
      expect(Buffer.from(image.data, 'base64')).toEqual(Buffer.from(bytes));
      expect(image.dataUrl.startsWith(`data:${image.contentType};base64,`)).toBe(true);
      expect(image.sizeBytes).toBe(bytes.length);
    }
  });

  it('recusa SVG, conteúdo que não bate com o tipo e arquivo vazio ou grande demais', () => {
    const create = (contentType: string, bytes: Uint8Array) => () =>
      CommunicationImage.create({ communicationId: 'c1', contentType, bytes, now: NOW });
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    expect(create('image/svg+xml', svg)).toThrow(CommunicationImageInvalidError);
    expect(create('image/png', svg)).toThrow(CommunicationImageInvalidError);
    expect(create('image/jpeg', PNG_BYTES)).toThrow(CommunicationImageInvalidError);
    expect(create('image/png', new Uint8Array())).toThrow(CommunicationImageInvalidError);
    const big = new Uint8Array(MAX_IMAGE_BYTES + 1);
    big.set(PNG_BYTES);
    expect(create('image/png', big)).toThrow(CommunicationImageInvalidError);
    const limit = new Uint8Array(MAX_IMAGE_BYTES);
    limit.set(PNG_BYTES);
    expect(create('image/png', limit)).not.toThrow();
  });
});

function setup(published = false) {
  const item = communication([{ scope: AudienceScope.Condominium }], published);
  const communications = new InMemoryCommunicationRepository([item]);
  const images = new InMemoryCommunicationImageRepository();
  const transaction = new ImmediateTransactionRunner();
  return {
    item,
    images,
    transaction,
    add: new AddCommunicationImageUseCase(communications, images, transaction, new FixedClock(NOW)),
    remove: new RemoveCommunicationImageUseCase(communications, images, transaction),
    list: new ListCommunicationImagesUseCase(
      new GetCommunicationUseCase(communications, new FakeAudienceDirectory()),
      images,
    ),
  };
}

describe('imagens do comunicado', () => {
  it('anexa no rascunho sob a trava do comunicado, até o limite', async () => {
    const context = setup();
    const command = {
      condominiumId: 'cond-1',
      communicationId: context.item.id,
      contentType: 'image/png',
      bytes: PNG_BYTES,
    };

    for (let index = 0; index < MAX_IMAGES_PER_COMMUNICATION; index += 1) {
      await context.add.execute(command);
    }
    await expect(context.add.execute(command)).rejects.toBeInstanceOf(CommunicationImageLimitError);
    expect(context.images.items).toHaveLength(MAX_IMAGES_PER_COMMUNICATION);
    expect(context.images.locks[0]).toBe(context.item.id);
    expect(context.transaction.calls).toBe(MAX_IMAGES_PER_COMMUNICATION + 1);
  });

  it('publicado não ganha nem perde imagem', async () => {
    const context = setup(true);

    await expect(
      context.add.execute({
        condominiumId: 'cond-1',
        communicationId: context.item.id,
        contentType: 'image/png',
        bytes: PNG_BYTES,
      }),
    ).rejects.toBeInstanceOf(CommunicationAlreadyPublishedError);
    await expect(
      context.remove.execute({
        condominiumId: 'cond-1',
        communicationId: context.item.id,
        imageId: 'qualquer',
      }),
    ).rejects.toBeInstanceOf(CommunicationAlreadyPublishedError);
  });

  it('comunicado de outro condomínio e imagem de outro comunicado respondem como inexistentes', async () => {
    const context = setup();
    const image = await context.add.execute({
      condominiumId: 'cond-1',
      communicationId: context.item.id,
      contentType: 'image/jpeg',
      bytes: JPEG_BYTES,
    });

    await expect(
      context.add.execute({
        condominiumId: 'cond-2',
        communicationId: context.item.id,
        contentType: 'image/png',
        bytes: PNG_BYTES,
      }),
    ).rejects.toBeInstanceOf(CommunicationNotFoundError);
    await expect(
      context.remove.execute({
        condominiumId: 'cond-1',
        communicationId: context.item.id,
        imageId: 'outra',
      }),
    ).rejects.toBeInstanceOf(CommunicationImageNotFoundError);

    await context.remove.execute({
      condominiumId: 'cond-1',
      communicationId: context.item.id,
      imageId: image.id,
    });
    expect(context.images.items).toHaveLength(0);
  });

  it('vê as imagens quem vê o comunicado: rascunho só para quem administra', async () => {
    const context = setup();
    await context.add.execute({
      condominiumId: 'cond-1',
      communicationId: context.item.id,
      contentType: 'image/png',
      bytes: PNG_BYTES,
    });
    const read = (canManage: boolean) =>
      context.list.execute({
        condominiumId: 'cond-1',
        userId: 'user-9',
        canManage,
        communicationId: context.item.id,
      });

    expect(await read(true)).toHaveLength(1);
    await expect(read(false)).rejects.toBeInstanceOf(CommunicationNotFoundError);
  });
});
