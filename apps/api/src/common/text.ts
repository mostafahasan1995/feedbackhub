import { applyDecorators } from '@nestjs/common';
import { ApiProperty, type ApiPropertyOptions } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { ValidateBy, ValidateIf } from 'class-validator';

interface Length {
  min: number;
  max: number;
}

interface Limits extends Length {
  /** The field may be missing. It may not be null. */
  optional?: boolean;
  /** The field may be null. An empty text becomes null: it is how a form says "nothing". */
  nullable?: boolean;
}

/**
 * One sign that people can see. A name of zero-width spaces would look like no name at all.
 * U+2800 is braille without a dot, and U+FFFC stands for a picture that is not there.
 */
const VISIBLE =
  /[^\p{Cc}\p{Cf}\p{Cs}\p{Z}\p{Default_Ignorable_Code_Point}\u2800\uFFFC]/u;

/** The rule of `Text`, for a text without spaces around it. */
function fits(value: unknown, { min, max }: Length): boolean {
  // PostgreSQL cannot store the character 0.
  if (typeof value !== 'string' || value.includes('\0')) return false;
  if (min > 0 && !VISIBLE.test(value)) return false;
  // Whole characters: an emoji is two units in value.length.
  const { length } = Array.from(value);
  return length >= min && length <= max;
}

/**
 * The same rule for a text that nobody can be asked to correct: a longer one is cut. Undefined
 * when that does not help.
 */
export function cutToFit(value: string, limits: Length): string | undefined {
  const text = Array.from(value.trim()).slice(0, limits.max).join('').trim();
  return fits(text, limits) ? text : undefined;
}

/**
 * Text from outside: without the spaces around it, and with a length that the database accepts.
 * class-validator's own Length counts some signs differently than PostgreSQL does.
 */
export const Text = (
  { min, max, optional = false, nullable = false }: Limits,
  options: Pick<ApiPropertyOptions, 'example' | 'description'> = {},
) =>
  applyDecorators(
    ApiProperty({
      ...options,
      type: String,
      minLength: nullable ? 0 : min,
      maxLength: max,
      required: !optional,
      ...(nullable && { nullable }),
    }),
    ValidateIf(
      (_object, value) =>
        !(optional && value === undefined) && !(nullable && value === null),
    ),
    Transform(({ value }: { value: unknown }) => {
      if (typeof value !== 'string') return value;
      const text = value.trim();
      return nullable && text === '' ? null : text;
    }),
    ValidateBy({
      name: 'text',
      validator: {
        validate: (value) => fits(value, { min, max }),
        defaultMessage: () => `must be a text of ${min} to ${max} characters`,
      },
    }),
  );
