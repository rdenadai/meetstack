import { z } from "zod";

type PatchShape<T extends z.ZodRawShape> = {
  [K in keyof T]: z.ZodOptional<
    T[K] extends z.ZodDefault<infer Inner> ? Inner : T[K]
  >;
};

/**
 * Like `.partial()`, but drops field defaults so a parsed patch holds only the
 * keys the caller sent. In zod 4, `.partial()` keeps `.default()` values, so
 * merging `{ ...current, ...patch }` would reset every untouched field.
 */
export function patchSchema<T extends z.ZodRawShape>(schema: z.ZodObject<T>) {
  const shape = Object.fromEntries(
    Object.entries(schema.shape).map(([key, field]) => [
      key,
      (
        (field instanceof z.ZodDefault ? field.unwrap() : field) as z.ZodType
      ).optional(),
    ]),
  ) as unknown as PatchShape<T>;
  return z.object(shape);
}
