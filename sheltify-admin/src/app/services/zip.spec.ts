import { crc32, createZip } from '@app/services/zip';

describe('zip', () => {
  it('computes the standard crc32', () => {
    expect(crc32(new TextEncoder().encode('123456789'))).toBe(0xcbf43926);
  });

  it('writes local headers, central directory and end record', async () => {
    const data = new TextEncoder().encode('hallo');
    const zip = new Uint8Array(await createZip([{ name: 'a.webp', data }]).arrayBuffer());
    const view = new DataView(zip.buffer);

    expect(view.getUint32(0, true)).toBe(0x04034b50);
    const centralOffset = 30 + 'a.webp'.length + data.length;
    expect(view.getUint32(centralOffset, true)).toBe(0x02014b50);
    const endOffset = zip.length - 22;
    expect(view.getUint32(endOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(endOffset + 10, true)).toBe(1);
    expect(view.getUint32(endOffset + 16, true)).toBe(centralOffset);
  });
});
