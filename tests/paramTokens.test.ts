import { describe, expect, it } from 'vitest';
import type { EndpointParam } from '@/shared/types';
import { tokenizeParamDescription } from '@/components/inspector/ParamTokenTextarea';

function makeParam(inLoc: 'body' | 'path' | 'query', name: string): EndpointParam {
  return {
    id: `${inLoc}_${name}`,
    in: inLoc,
    name,
    type: 'string',
    required: inLoc === 'path' || inLoc === 'body',
    example: '',
  };
}

describe('tokenizeParamDescription', () => {
  it('highlights defined {body}, :path, and ?query tokens even with identical names', () => {
    const params = [
      makeParam('body', 'test'),
      makeParam('path', 'test'),
      makeParam('query', 'test'),
    ];
    const input = 'Kirim {test}, ambil :test lalu filter ?test selesai.';
    const segments = tokenizeParamDescription(input, params);

    expect(segments).toEqual([
      { text: 'Kirim ', kind: 'text' },
      { text: '{test}', kind: 'body' },
      { text: ', ambil ', kind: 'text' },
      { text: ':test', kind: 'path' },
      { text: ' lalu filter ', kind: 'text' },
      { text: '?test', kind: 'query' },
      { text: ' selesai.', kind: 'text' },
    ]);
  });

  it('leaves undefined :unknown and ?other tokens as plain text', () => {
    const params = [makeParam('path', 'id')];
    const input = 'Cek :id, abaikan :unknown dan ?other.';
    const segments = tokenizeParamDescription(input, params);

    expect(segments).toEqual([
      { text: 'Cek ', kind: 'text' },
      { text: ':id', kind: 'path' },
      { text: ', abaikan :unknown dan ?other.', kind: 'text' },
    ]);
  });

  it('prefers longer token names and respects identifier boundaries', () => {
    const params = [makeParam('path', 'user'), makeParam('path', 'user_id'), makeParam('path', 'id')];
    const input = 'Ambil :user_id milik :user, bukan :identity atau foo:id dan :user-slug.';
    const segments = tokenizeParamDescription(input, params);

    expect(segments).toEqual([
      { text: 'Ambil ', kind: 'text' },
      { text: ':user_id', kind: 'path' },
      { text: ' milik ', kind: 'text' },
      { text: ':user', kind: 'path' },
      { text: ', bukan :identity atau foo:id dan :user-slug.', kind: 'text' },
    ]);
  });

  it('reconstructs the exact original string when concatenated', () => {
    const params = [makeParam('path', 'id'), makeParam('query', 'cari')];
    const input = 'Baris 1 :id\nBaris 2 memakai ?cari\n';
    const segments = tokenizeParamDescription(input, params);

    expect(segments.map((s) => s.text).join('')).toBe(input);
    expect(tokenizeParamDescription('', params)).toEqual([]);
  });
});
