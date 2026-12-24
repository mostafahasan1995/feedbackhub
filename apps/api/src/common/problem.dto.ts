import { ApiProperty } from '@nestjs/swagger';

export class FieldErrorDto {
  @ApiProperty({ example: 'title' })
  field: string;

  @ApiProperty()
  message: string;
}

/** The body of every error, sent as application/problem+json (RFC 9457). */
export class ProblemDto {
  @ApiProperty({ type: 'integer', example: 400 })
  status: number;

  @ApiProperty({ example: 'Bad Request' })
  title: string;

  @ApiProperty()
  detail: string;

  @ApiProperty({ example: 'validation_failed' })
  code: string;

  @ApiProperty({ type: [FieldErrorDto], required: false })
  errors?: FieldErrorDto[];
}
