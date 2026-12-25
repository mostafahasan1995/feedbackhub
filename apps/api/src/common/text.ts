import { applyDecorators } from '@nestjs/common';
import { ApiProperty, type ApiPropertyOptions } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ValidateBy, ValidateIf } from 'class-validator';

interface Limits {
  min: number;
  max: number;
  /** The field may be missing. It may not be null. */
  optional?: boolean;
}

/**
 * One sign that people can see. A name of zero-width spaces would look like no name at all.
 * U+2800 is braille without a dot, and U+FFFC stands for a picture that is not there.
 */
const VISIBLE =
  /[^\p{Cc}\p{Cf}\p{Cs}\p{Z}\p{Default_Ignorable_Code_Point}\u2800\uFFFC]/u;

/**
 * Text from outside: without the spaces around it, and with a length that the database accepts.
 * class-validator's own Length counts some signs differently than PostgreSQL does.
 */
export const Text = (
  { min, max, optional = false }: Limits,
  options: Pick<ApiPropertyOptions, 'example'> = {},
) =>
  applyDecorators(
    ApiProperty({
      ...options,
      type: String,
      minLength: min,
      maxLength: max,
      required: !optional,
    }),
    ValidateIf((_object, value) => !optional || value !== undefined),
    Transform(({ value }: { value: unknown }) =>
      typeof value === 'string' ? value.trim() : value,
    ),
    ValidateBy({
      name: 'text',
      validator: {
        validate: (value) => {
          // PostgreSQL cannot store the character 0.
          if (typeof value !== 'string' || value.includes('\0')) return false;
          if (min > 0 && !VISIBLE.test(value)) return false;
          // Whole characters: an emoji is two units in value.length.
          const length = Array.from(value).length;
          return length >= min && length <= max;
        },
        defaultMessage: () => `must be a text of ${min} to ${max} characters`,
      },
    }),
  );
