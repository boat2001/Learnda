// The photo step of every sign-up: choose one or take one, shrunk to a
// 512px square before it is sent.
import { useEffect, useMemo, useRef } from 'react';
import { FiCamera, FiImage } from 'react-icons/fi';
import { AccountAvatar } from './pieces';

const PHOTO_SIZE = 512;

/** Shrinks the photo to a 512px square JPEG: smaller uploads on mobile data. */
async function squarePhoto(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    canvas.getContext('2d').drawImage(
      bitmap,
      (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side,
      0, 0, PHOTO_SIZE, PHOTO_SIZE,
    );
    bitmap.close?.();
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    return blob ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
  } catch {
    return file; // older browsers: send it as it is (the server limits size)
  }
}

export default function PhotoPicker({ photo, onChange, name }) {
  const cameraRef = useRef(null);
  const galleryRef = useRef(null);
  const preview = useMemo(() => (photo ? URL.createObjectURL(photo) : null), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const pick = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (file) onChange(await squarePhoto(file));
  };

  return (
    <div className="la-photo">
      {preview
        ? <span className="la-avatar la-avatar--lg"><img src={preview} alt="Profile" /></span>
        : <AccountAvatar name={name} size="lg" />}
      <div className="la-photo__actions">
        <div className="la-photo__buttons">
          <button type="button" className="la-btn la-btn--secondary la-btn--small" onClick={() => galleryRef.current?.click()}>
            <FiImage aria-hidden="true" /> Choose a photo
          </button>
          <button type="button" className="la-btn la-btn--ghost la-btn--small" onClick={() => cameraRef.current?.click()}>
            <FiCamera aria-hidden="true" /> Take a photo
          </button>
        </div>
        {photo ? (
          <button type="button" className="la-link" onClick={() => onChange(null)}>Remove</button>
        ) : null}
      </div>
      <input ref={cameraRef} type="file" accept="image/*" capture="user" hidden onChange={pick} />
      <input ref={galleryRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pick} />
    </div>
  );
}
