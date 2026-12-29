// The poster of a month as a picture file (1080 by 1350), made on the phone. The places
// come from the marks, the colours and the letters from what is on the screen, mark by
// mark, so both look the same in light and in dark mode.
import { HEIGHT, WIDTH, type Mark } from './poster';

async function load(src: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

export async function pictureOf(svg: SVGSVGElement, marks: Mark[], photo: string | null, name: string): Promise<File> {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const pen = canvas.getContext('2d')!;
  const letters = getComputedStyle(svg).fontFamily;
  const [image] = await Promise.all([photo ? load(photo) : null, document.fonts.load(`600 40px ${letters}`)]);
  marks.forEach((m, i) => {
    const css = getComputedStyle(svg.children[i]);
    pen.save();
    if (m.at) {
      const [x, y, scale, turn, mirrored] = m.at;
      pen.translate(x, y);
      pen.rotate((turn * Math.PI) / 180);
      pen.scale(mirrored ? -scale : scale, scale);
      if (m.look.startsWith('bean')) pen.translate(-256, -256);
    }
    pen.globalAlpha = Number(css.opacity) * Number('d' in m && m.line ? css.strokeOpacity : css.fillOpacity);
    if ('text' in m) {
      pen.font = `${css.fontWeight} ${m.size}px ${css.fontFamily}`;
      pen.textAlign = m.anchor === 'middle' ? 'center' : m.anchor ?? 'start';
      pen.fillStyle = css.fill;
      pen.fillText(m.text, m.x, m.y);
    } else if ('photo' in m) {
      if (image) {
        const { x, y, width, height, round: r } = m;
        pen.beginPath();
        pen.moveTo(x + r, y);
        pen.arcTo(x + width, y, x + width, y + height, r);
        pen.arcTo(x + width, y + height, x, y + height, r);
        pen.arcTo(x, y + height, x, y, r);
        pen.arcTo(x, y, x + width, y, r);
        pen.clip();
        // The middle of the photo, as large as it has to be to fill the place
        const large = Math.max(width / image.naturalWidth, height / image.naturalHeight);
        const [w, h] = [image.naturalWidth * large, image.naturalHeight * large];
        pen.drawImage(image, x + (width - w) / 2, y + (height - h) / 2, w, h);
      }
    } else if (m.line) {
      pen.lineWidth = m.line;
      pen.lineCap = 'round';
      pen.lineJoin = 'round';
      pen.strokeStyle = css.stroke;
      pen.stroke(new Path2D(m.d));
    } else {
      pen.fillStyle = css.fill;
      pen.fill(new Path2D(m.d));
    }
    pen.restore();
  });
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/png'));
  if (!blob) throw new Error('The phone couldn\'t make the picture');
  return new File([blob], name, { type: 'image/png' });
}
