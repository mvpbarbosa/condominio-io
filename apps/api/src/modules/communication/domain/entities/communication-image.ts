import { randomUUID } from 'node:crypto';
import { Entity } from '../../../../shared/domain/entity';
import { CommunicationImageInvalidError } from '../errors';

export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MAX_IMAGES_PER_COMMUNICATION = 5;

export enum ImageType {
  Jpeg = 'image/jpeg',
  Png = 'image/png',
  Webp = 'image/webp',
}

export const IMAGE_CONTENT_TYPES: readonly string[] = Object.values(ImageType);

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function ascii(bytes: Uint8Array, start: number, end: number): string {
  return String.fromCharCode(...bytes.subarray(start, end));
}

// O conteúdo precisa ser do tipo declarado: SVG ou HTML com nome de imagem nunca entram, porque
// carregam script.
const SIGNATURES: Record<ImageType, (bytes: Uint8Array) => boolean> = {
  [ImageType.Jpeg]: (bytes) => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff,
  [ImageType.Png]: (bytes) => PNG_SIGNATURE.every((value, index) => bytes[index] === value),
  [ImageType.Webp]: (bytes) => ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 12) === 'WEBP',
};

export interface CommunicationImageProps {
  communicationId: string;
  contentType: ImageType;
  // Base64 do arquivo: a imagem fica no banco, junto do comunicado (ADR-0032).
  data: string;
  sizeBytes: number;
  createdAt: Date;
}

export interface CreateCommunicationImageInput {
  communicationId: string;
  contentType: string;
  bytes: Uint8Array;
  now: Date;
}

export class CommunicationImage extends Entity {
  private constructor(
    id: string,
    private readonly props: CommunicationImageProps,
  ) {
    super(id);
  }

  static create(input: CreateCommunicationImageInput): CommunicationImage {
    const declared = input.contentType.split(';')[0].trim().toLowerCase();
    const contentType = Object.values(ImageType).find((type) => String(type) === declared);
    if (!contentType) {
      throw new CommunicationImageInvalidError('use JPEG, PNG ou WebP');
    }
    if (input.bytes.length === 0 || input.bytes.length > MAX_IMAGE_BYTES) {
      throw new CommunicationImageInvalidError('a imagem precisa ter até 1 MB');
    }
    if (!SIGNATURES[contentType](input.bytes)) {
      throw new CommunicationImageInvalidError('o conteúdo não é do tipo informado');
    }
    return new CommunicationImage(randomUUID(), {
      communicationId: input.communicationId,
      contentType,
      data: Buffer.from(input.bytes).toString('base64'),
      sizeBytes: input.bytes.length,
      createdAt: input.now,
    });
  }

  static restore(id: string, props: CommunicationImageProps): CommunicationImage {
    return new CommunicationImage(id, props);
  }

  get communicationId(): string {
    return this.props.communicationId;
  }

  get contentType(): ImageType {
    return this.props.contentType;
  }

  get data(): string {
    return this.props.data;
  }

  get sizeBytes(): number {
    return this.props.sizeBytes;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get dataUrl(): string {
    return `data:${this.props.contentType};base64,${this.props.data}`;
  }
}
