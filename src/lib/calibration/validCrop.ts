/** Find the largest rectangle with valid source coordinates in every pixel. */
export function validCrop(xs: Float32Array, ys: Float32Array, width: number, height: number) {
  const heights = new Int32Array(width + 1);
  const stack = new Int32Array(width + 1);
  let best = { x: 0, y: 0, width: 0, height: 0 };
  for (let y = 0; y < height; y++) {
    let size = 0;
    // Each column counts consecutive valid rows. A shorter column closes
    // rectangles to its left; the final zero flushes the remaining stack.
    for (let x = 0; x <= width; x++) {
      if (x < width) {
        const i = y * width + x;
        const sx = xs[i]!;
        const sy = ys[i]!;
        heights[x] = sx >= 0 && sx <= width - 1 && sy >= 0 && sy <= height - 1 ? heights[x]! + 1 : 0;
      }
      while (size && heights[stack[size - 1]!]! > heights[x]!) {
        const h = heights[stack[--size]!]!;
        const left = size ? stack[size - 1]! + 1 : 0;
        if ((x - left) * h > best.width * best.height) {
          best = { x: left, y: y + 1 - h, width: x - left, height: h };
        }
      }
      stack[size++] = x;
    }
  }
  if (!best.width) throw new Error('No valid image area remains. Turn off cropping or try another calibration.');
  return best;
}
