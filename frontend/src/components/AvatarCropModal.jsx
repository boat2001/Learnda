import { useRef, useState, useCallback } from 'react';
import { createPortal } from 'react-dom';
import ReactCrop, { centerCrop, convertToPixelCrop, makeAspectCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { FiCheck, FiX } from 'react-icons/fi';

function centerSquareCrop(width, height) {
  return centerCrop(
    makeAspectCrop({ unit: '%', width: 80 }, 1, width, height),
    width,
    height
  );
}

async function getCroppedBlob(imgEl, crop) {
  const canvas = document.createElement('canvas');
  const scaleX = imgEl.naturalWidth / imgEl.width;
  const scaleY = imgEl.naturalHeight / imgEl.height;
  const outputSize = 400;
  canvas.width = outputSize;
  canvas.height = outputSize;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(
    imgEl,
    crop.x * scaleX,
    crop.y * scaleY,
    crop.width * scaleX,
    crop.height * scaleY,
    0,
    0,
    outputSize,
    outputSize
  );
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
}

export default function AvatarCropModal({ src, onConfirm, onCancel }) {
  const imgRef = useRef(null);
  const [crop, setCrop] = useState();
  const [completedCrop, setCompletedCrop] = useState();

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // The starting square counts as a finished crop, so "Use Photo" works
  // without dragging first (onComplete only fires after a drag).
  const onImageLoad = useCallback((e) => {
    const { width, height } = e.currentTarget;
    const initial = centerSquareCrop(width, height);
    setCrop(initial);
    setCompletedCrop(convertToPixelCrop(initial, width, height));
  }, []);

  const handleConfirm = async () => {
    if (!completedCrop?.width || !imgRef.current || busy) return;
    setBusy(true);
    setError('');
    try {
      const blob = await getCroppedBlob(imgRef.current, completedCrop);
      if (!blob) throw new Error('crop failed');
      onConfirm(blob);
    } catch {
      setError('We could not use that photo. Try another one.');
      setBusy(false);
    }
  };

  const modalRoot = document.getElementById('modal-root');
  if (!modalRoot) return null;

  return createPortal(
    <div
      className="crop-modal-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile photo"
    >
      <div className="crop-modal">
        <p className="crop-modal__title">Crop your photo</p>
        <p className="crop-modal__hint">Drag to reposition · Resize from the corner handles</p>
        <div className="crop-modal__canvas">
          <ReactCrop
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            aspect={1}
            keepSelection
          >
            <img
              ref={imgRef}
              src={src}
              onLoad={onImageLoad}
              onError={() => setError('This photo cannot be opened here. Try a JPG or PNG photo.')}
              alt="Crop preview"
              className="crop-modal__image"
            />
          </ReactCrop>
        </div>
        {error ? <p className="crop-modal__error" role="alert">{error}</p> : null}
        <div className="crop-modal__actions">
          <button type="button" className="crop-btn crop-btn--cancel" onClick={onCancel}>
            <FiX aria-hidden /> Cancel
          </button>
          <button
            type="button"
            className="crop-btn crop-btn--confirm"
            onClick={handleConfirm}
            disabled={!completedCrop?.width || busy}
          >
            <FiCheck aria-hidden /> {busy ? 'One moment…' : 'Use Photo'}
          </button>
        </div>
      </div>
    </div>,
    modalRoot
  );
}
