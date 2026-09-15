import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class FieldViolationDto {
  @ApiProperty({ example: 'guests' })
  field!: string;

  @ApiProperty({ example: ['guests must not be less than 1'] })
  messages!: string[];
}

export class ErrorResponseDto {
  @ApiProperty({ example: 'VALIDATION_ERROR' })
  code!: string;

  @ApiProperty({ example: 'Request validation failed' })
  message!: string;

  @ApiProperty({ example: '1b4e28ba-2fa1-11d2-883f-0016d3cca427' })
  requestId!: string;

  @ApiPropertyOptional({ type: () => [FieldViolationDto] })
  details?: FieldViolationDto[];
}
