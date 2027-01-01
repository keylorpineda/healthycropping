import { choosePictureSize, downscaleScanPhoto, MAX_SCAN_PHOTO_EDGE } from '@/services/scanPhoto';

describe('choosePictureSize', () => {
  const deviceSizes = ['4080x3060', '3264x2448', '1920x1080', '1600x1200', '640x480'];

  it('picks the smallest size that still reaches the long edge', () => {
    expect(choosePictureSize(deviceSizes)).toBe('1600x1200');
  });

  it('honours a different long edge', () => {
    expect(choosePictureSize(deviceSizes, 2000)).toBe('3264x2448');
  });

  it('falls back to the largest size when none reaches the long edge', () => {
    expect(choosePictureSize(['640x480', '320x240'])).toBe('640x480');
  });

  it('ignores entries it cannot read and returns nothing without usable sizes', () => {
    expect(choosePictureSize(['bogus', '1600x1200'])).toBe('1600x1200');
    expect(choosePictureSize(['bogus', '0x0'])).toBeUndefined();
    expect(choosePictureSize([])).toBeUndefined();
  });
});

describe('downscaleScanPhoto', () => {
  it('leaves a photo that is already small alone', async () => {
    const manipulate = jest.fn();

    await expect(
      downscaleScanPhoto('file:///small.jpg', 1200, 900, MAX_SCAN_PHOTO_EDGE, manipulate),
    ).resolves.toBe('file:///small.jpg');
    expect(manipulate).not.toHaveBeenCalled();
  });

  it('leaves the photo alone when the picker reports no size', async () => {
    const manipulate = jest.fn();

    await expect(
      downscaleScanPhoto(
        'file:///unknown.jpg',
        undefined,
        undefined,
        MAX_SCAN_PHOTO_EDGE,
        manipulate,
      ),
    ).resolves.toBe('file:///unknown.jpg');
    expect(manipulate).not.toHaveBeenCalled();
  });

  it('resizes a landscape photo by its width', async () => {
    const manipulate = jest.fn().mockResolvedValue({
      uri: 'file:///resized.jpg',
      width: 1600,
      height: 1200,
    });

    await expect(
      downscaleScanPhoto('file:///big.jpg', 8160, 6120, MAX_SCAN_PHOTO_EDGE, manipulate),
    ).resolves.toBe('file:///resized.jpg');
    expect(manipulate).toHaveBeenCalledWith(
      'file:///big.jpg',
      [{ resize: { width: MAX_SCAN_PHOTO_EDGE } }],
      expect.objectContaining({ compress: 0.9 }),
    );
  });

  it('resizes a portrait photo by its height', async () => {
    const manipulate = jest.fn().mockResolvedValue({
      uri: 'file:///resized.jpg',
      width: 1200,
      height: 1600,
    });

    await downscaleScanPhoto('file:///tall.jpg', 3000, 4000, MAX_SCAN_PHOTO_EDGE, manipulate);
    expect(manipulate).toHaveBeenCalledWith(
      'file:///tall.jpg',
      [{ resize: { height: MAX_SCAN_PHOTO_EDGE } }],
      expect.objectContaining({ compress: 0.9 }),
    );
  });

  it('keeps the original photo when resizing fails', async () => {
    const manipulate = jest.fn().mockRejectedValue(new Error('out of memory'));

    await expect(
      downscaleScanPhoto('file:///big.jpg', 8160, 6120, MAX_SCAN_PHOTO_EDGE, manipulate),
    ).resolves.toBe('file:///big.jpg');
  });
});
