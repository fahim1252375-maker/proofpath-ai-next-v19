import { describe, expect, it } from 'vitest';
import { LocalOcrError, extractLocalOcr } from '../src/modules/documents/local-ocr.js';

describe('local OCR boundary', () => {
  it('rejects unsupported MIME types before invoking an engine', async () => {
    await expect(extractLocalOcr(Buffer.from('synthetic'), 'text/plain', 'eng', { binary: 'definitely-not-installed' })).rejects.toMatchObject({ code: 'OCR_UNSUPPORTED_MIME' });
  });

  it('rejects oversized input without writing or calling a provider', async () => {
    try {
      await extractLocalOcr(Buffer.alloc(10 * 1024 * 1024 + 1), 'image/png', 'eng', { binary: 'definitely-not-installed' });
      throw new Error('expected OCR input error');
    } catch (error) {
      expect(error).toBeInstanceOf(LocalOcrError);
      expect((error as LocalOcrError).code).toBe('OCR_INPUT_TOO_LARGE');
    }
  });
});
