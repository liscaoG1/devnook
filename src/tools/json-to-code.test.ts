import { describe, expect, test } from 'vitest';
import { generateCodeFromJson } from './json-to-code';

const SAMPLE =
  '{"userId":42,"score":9.5,"active":true,"tags":["a","b"],"items":[{"id":1},{"id":2,"note":null}]}';

describe('generateCodeFromJson', () => {
  test('generates Zod schema with optional/nullable fields', () => {
    const res = generateCodeFromJson(SAMPLE, { target: 'zod', rootName: 'Profile' });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('export const profileSchema = z.object({');
    expect(res.output).toContain('userId: z.number().int(),');
    expect(res.output).toContain('note: z.null().optional(),');
    expect(res.output).toContain('export type Profile = z.infer<typeof profileSchema>;');
  });

  test('generates Go structs with json tags and omitempty', () => {
    const res = generateCodeFromJson(SAMPLE, { target: 'go', rootName: 'Profile' });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('type Profile struct');
    expect(res.output).toContain('UserId int64 `json:"userId"`');
    expect(res.output).toContain('Score float64 `json:"score"`');
  });

  test('generates Rust Serde structs with snake_case renames', () => {
    const res = generateCodeFromJson(SAMPLE, { target: 'rust', rootName: 'Profile' });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('pub struct Profile');
    expect(res.output).toContain('#[serde(rename = "userId")]');
    expect(res.output).toContain('pub user_id: i64,');
  });

  test('generates Python Pydantic v2 models', () => {
    const res = generateCodeFromJson(SAMPLE, { target: 'pydantic', rootName: 'Profile' });
    expect(res.status).toBe('ok');
    if (res.status !== 'ok') return;
    expect(res.output).toContain('class Profile(BaseModel):');
    expect(res.output).toContain('user_id: int = Field(alias="userId")');
  });

  test('rejects invalid JSON cleanly', () => {
    expect(generateCodeFromJson('{bad', { target: 'zod' }).status).toBe('error');
  });
});
