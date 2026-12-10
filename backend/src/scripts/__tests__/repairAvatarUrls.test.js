const { repairedAvatarUrl } = require('../repair_avatar_urls');

describe('repairedAvatarUrl', () => {
  const privateUrl = 'https://abc123.r2.cloudflarestorage.com/learnda-content/uploads/1765000000000_avatar.jpg';

  it('points a private R2 link at the backend when there is no public URL', () => {
    expect(repairedAvatarUrl(privateUrl)).toBe('/uploads/1765000000000_avatar.jpg');
  });

  it('uses the public bucket URL when one is set', () => {
    expect(repairedAvatarUrl(privateUrl, { publicBase: 'https://pub-x.r2.dev/' }))
      .toBe('https://pub-x.r2.dev/uploads/1765000000000_avatar.jpg');
  });

  it('handles virtual-hosted R2 links and a custom endpoint', () => {
    expect(repairedAvatarUrl('https://learnda-content.abc123.r2.cloudflarestorage.com/uploads/a.png')).toBe('/uploads/a.png');
    expect(repairedAvatarUrl('https://files.example.com/bucket/uploads/b.webp', { endpoint: 'https://files.example.com' }))
      .toBe('/uploads/b.webp');
  });

  it('leaves working links alone', () => {
    expect(repairedAvatarUrl('/uploads/a.jpg')).toBeNull();
    expect(repairedAvatarUrl('https://pub-x.r2.dev/uploads/a.jpg')).toBeNull();
    expect(repairedAvatarUrl('https://lh3.googleusercontent.com/photo.jpg')).toBeNull();
    expect(repairedAvatarUrl(null)).toBeNull();
  });

  it('skips names the backend will not serve', () => {
    expect(repairedAvatarUrl('https://abc.r2.cloudflarestorage.com/b/uploads/bad%20name.jpg')).toBeNull();
    expect(repairedAvatarUrl('https://abc.r2.cloudflarestorage.com/b/other/a.jpg')).toBeNull();
  });
});
