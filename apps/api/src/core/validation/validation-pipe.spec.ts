import { HttpException } from '@nestjs/common';
import { Type } from 'class-transformer';
import { IsInt, IsString, Min, ValidateNested } from 'class-validator';
import { describe, expect, it } from 'vitest';
import { createValidationPipe } from './validation-pipe';

class AddressDto {
  @IsString()
  street!: string;
}

class SampleDto {
  @IsString()
  name!: string;

  @IsInt()
  @Min(1)
  guests!: number;

  @ValidateNested()
  @Type(() => AddressDto)
  address!: AddressDto;
}

const pipe = createValidationPipe();

async function rejectionOf(payload: unknown): Promise<Record<string, unknown>> {
  try {
    await pipe.transform(payload, { type: 'body', metatype: SampleDto });
  } catch (error) {
    if (error instanceof HttpException) return error.getResponse() as Record<string, unknown>;
    throw error;
  }
  throw new Error('payload deveria ser rejeitado');
}

describe('createValidationPipe', () => {
  it('converte violações em detalhes por campo, incluindo campos aninhados', async () => {
    const response = await rejectionOf({ name: 1, guests: 0, address: { street: 2 } });

    expect(response.code).toBe('VALIDATION_ERROR');
    expect(response.details).toEqual([
      { field: 'name', messages: ['name must be a string'] },
      { field: 'guests', messages: ['guests must not be less than 1'] },
      { field: 'address.street', messages: ['street must be a string'] },
    ]);
  });

  it('rejeita propriedades não declaradas no DTO', async () => {
    const response = await rejectionOf({
      name: 'Salão',
      guests: 2,
      address: { street: 'Rua A' },
      isAdmin: true,
    });

    expect(response.details).toEqual([
      { field: 'isAdmin', messages: ['property isAdmin should not exist'] },
    ]);
  });

  it('retorna uma instância do DTO quando o payload é válido', async () => {
    const result: unknown = await pipe.transform(
      { name: 'Salão', guests: 2, address: { street: 'Rua A' } },
      { type: 'body', metatype: SampleDto },
    );

    expect(result).toBeInstanceOf(SampleDto);
  });
});
