import { safeFileName, zipFileName } from '@app/services/images-zip-download';
import { CmsImage } from 'sheltify-lib/cms-types';

function image(id: string, originalFileName: string): CmsImage {
  return { ID: id, OriginalFileName: originalFileName, LargestAvailableSize: 'xlarge' } as CmsImage;
}

describe('zipFileName', () => {
  it('uses the extension of the stored file and numbers taken names', () => {
    const taken = new Set<string>();
    expect(zipFileName(image('1', 'Hund.JPG'), taken)).toBe('Hund.webp');
    expect(zipFileName(image('2', 'hund.png'), taken)).toBe('hund (2).webp');
    expect(zipFileName(image('3', 'logo.svg'), taken)).toBe('logo.svg');
    expect(zipFileName(image('4', ''), taken)).toBe('4.webp');
  });
});

describe('safeFileName', () => {
  it('replaces characters not allowed in file names', () => {
    expect(safeFileName('Bello/Luna?', 'x')).toBe('Bello_Luna_');
    expect(safeFileName('  ', 'Tier')).toBe('Tier');
  });
});
