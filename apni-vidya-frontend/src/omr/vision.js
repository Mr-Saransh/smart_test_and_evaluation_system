export function pixels(source, max = 2100) {
  const w = source.videoWidth || source.width,
    h = source.videoHeight || source.height;
  if (!w || !h || w * h > 48000000) throw Error('Invalid image size');
  const c = document.createElement('canvas'),
    scale = Math.min(1, max / Math.max(w, h));
  c.width = w * scale;
  c.height = h * scale;
  const ctx = c.getContext('2d');
  ctx.drawImage(source, 0, 0, c.width, c.height);
  return ctx.getImageData(0, 0, c.width, c.height);
}
export function reader() {
  const worker = new Worker(new URL('./vision.worker.js', import.meta.url), { type: 'module' });
  return {
    stop: () => worker.terminate(),
    read: (image, layout, sensitivity) =>
      new Promise((resolve, reject) => {
        worker.onerror = (e) => reject(Error(e.message || 'Cannot load OpenCV'));
        worker.onmessage = ({ data }) =>
          data.error ? reject(Object.assign(Error(data.error), data)) : resolve(data);
        worker.postMessage({ image, layout, sensitivity }, [image.data.buffer]);
      }),
  };
}
