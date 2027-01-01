import { memo } from 'react';
import katex from 'katex';
import 'katex/dist/katex.min.css';
import { frame, square, type CameraModel, type ProjectedCorner } from './projection';

const tex = String.raw;

/** Only local formula templates and numeric values are passed to KaTeX. */
const Formula = memo(function Formula({ expression }: { expression: string }) {
  return <div className="overflow-x-auto text-sm text-ink sm:text-base"
    dangerouslySetInnerHTML={{ __html: katex.renderToString(expression, { displayMode: true, trust: false }) }} />;
});

export const ProjectionMath = memo(function ProjectionMath({ model, corner }: { model: CameraModel; corner: ProjectedCorner }) {
  const { bx, by, X, Y, Z, x, y, u, v, scale } = corner;
  const shift = model.focal * Math.abs(scale - 1) * Math.hypot(x, y);
  return (
    <div className="space-y-8 pt-4">
      <div>
        <h3 className="text-2xl font-semibold tracking-tight">Where does this corner land?</h3>
        <p className="mt-2 max-w-3xl leading-6 text-ink-mid">Imagine a transparent screen between the lens and the sheet. This is the blue image plane in the 3D view. The yellow ray crosses it at the ideal position of the corner. Lens distortion shifts that point in the photo.</p>
      </div>
      <div className="divide-y divide-line/60 border-y border-line/60">
        <article className="grid items-center gap-x-8 py-6 md:grid-cols-2">
          <div>
            <h4 className="text-lg font-semibold">Locate the corner in space</h4>
            <p className="mt-2 text-sm leading-6 text-ink-mid">Each square is {square} mm wide. Measuring right and down from the sheet’s centre puts this corner at <span className="num text-warn">({bx}, {by}) mm</span>. We rotate the sheet by {model.tilt}° and place its centre {model.distance} mm in front of the camera. Together, rotation R and translation t give the corner’s new coordinates (X, Y, Z).</p>
          </div>
          <div className="min-w-0">
            <Formula expression={tex`\mathbf P_{\rm cam} = R\mathbf P_{\rm sheet}+\mathbf t`} />
            <p className="num text-center text-sm text-accent">({X.toFixed(1)}, {Y.toFixed(1)}, {Z.toFixed(1)}) mm</p>
          </div>
        </article>
        <article className="grid items-center gap-x-8 py-6 md:grid-cols-2">
          <div>
            <h4 className="text-lg font-semibold">Account for distance</h4>
            <p className="mt-2 text-sm leading-6 text-ink-mid">Move the sheet farther away. The pattern shrinks because the camera divides the horizontal and vertical positions by depth Z. Tilt the sheet and one side gets closer, making its squares appear larger.</p>
          </div>
          <div className="min-w-0">
            <Formula expression={tex`x = \frac{X}{Z},\qquad y = \frac{Y}{Z}`} />
            <p className="num text-center text-sm text-accent">({x.toFixed(3)}, {y.toFixed(3)})</p>
          </div>
        </article>
        <article className="grid items-center gap-x-8 py-6 md:grid-cols-2">
          <div>
            <h4 className="text-lg font-semibold">Apply lens distortion</h4>
            <p className="mt-2 text-sm leading-6 text-ink-mid">Try the distortion slider with a corner near the edge, then one near the centre. This example uses a single coefficient, k₁. Negative values pull points inward. Positive values push them outward. The farther a point is from the centre, the more it moves.</p>
          </div>
          <div className="min-w-0">
            <Formula expression={tex`s=1+k_1(x^2+y^2)`} />
            <p className="num text-center text-sm text-accent">k₁ = {model.distortion.toFixed(2)} · {shift.toFixed(1)} px {scale === 1 ? 'shift' : scale < 1 ? 'inward' : 'outward'}</p>
          </div>
        </article>
        <article className="grid items-center gap-x-8 py-6 md:grid-cols-2">
          <div>
            <h4 className="text-lg font-semibold">Find the pixel in the photo</h4>
            <p className="mt-2 text-sm leading-6 text-ink-mid">The focal length converts the scaled coordinates into pixels. This example uses the same focal length on both axes and places the optical centre of the image at ({frame.width / 2}, {frame.height / 2}). Pixel coordinates start at the top left.</p>
          </div>
          <div className="min-w-0">
            <Formula expression={tex`\begin{aligned}u &= ${model.focal}\,s\,x + ${frame.width / 2} \\ v &= ${model.focal}\,s\,y + ${frame.height / 2}\end{aligned}`} />
            <p className="num text-center text-sm text-warn">({u.toFixed(1)}, {v.toFixed(1)}) px</p>
          </div>
        </article>
      </div>
      <section className="max-w-3xl space-y-3">
        <h3 className="text-2xl font-semibold tracking-tight">How calibration works backwards</h3>
        <p className="leading-7 text-ink-mid">In a real photo, we know the sheet dimensions and can see where its corners landed. Calibration finds the lens settings and sheet poses that best explain those pixels.</p>
        <p className="leading-7 text-ink-mid">A larger focal length and a closer sheet can look almost identical in one photo. Tilting the sheet helps separate those effects. Moving it into the corners reveals more of the lens distortion. That’s why varied angles and positions matter.</p>
      </section>
      <details className="rounded-xl border border-line/70 bg-paper/50 px-4 sm:px-6">
        <summary className="cursor-pointer py-4 font-medium text-accent">Camera matrix, distortion coefficients and RMS error</summary>
        <div className="grid gap-6 pb-6 text-sm leading-6 text-ink-mid lg:grid-cols-2">
          <div className="min-w-0">
            <h4 className="font-semibold text-ink">One lens model, many poses</h4>
            <p>The camera matrix K holds the focal lengths and principal point. These intrinsics stay fixed across photos. The extrinsics R and t change with each pose.</p>
            <Formula expression={tex`K=\begin{bmatrix}f_x&0&c_x\\0&f_y&c_y\\0&0&1\end{bmatrix}`} />
            <p>Pin a photo to use the sheet as the world reference for that placement — for example under a fixed camera, to register several cameras that photographed the same setup, or as a datum for a repeatable rig. The inverse pose gives the camera’s orientation and centre in that frame. Pinning does not change the lens fit, and a single photo’s out-of-plane distance is the least certain part of the pose.</p>
            <Formula expression={tex`R_{\rm camera}=R^\top,\quad \mathbf C=-R^\top\mathbf t`} />
          </div>
          <div className="min-w-0">
            <h4 className="font-semibold text-ink">OpenCV’s standard distortion model</h4>
            <p>The standard model uses three radial coefficients and two tangential coefficients. The rational model adds three more radial terms in the denominator.</p>
            <Formula expression={tex`\begin{aligned} r^2 &= x^2+y^2\\s &=1+k_1r^2+k_2r^4+k_3r^6\\ x_d &=sx+2p_1xy+p_2(r^2+2x^2)\\ y_d &=sy+p_1(r^2+2y^2)+2p_2xy\end{aligned}`} />
            <Formula expression={tex`u=f_x x_d+c_x,\quad v=f_y y_d+c_y`} />
          </div>
          <div className="min-w-0 border-t border-line/60 pt-5 lg:col-span-2 lg:grid lg:grid-cols-2 lg:items-center lg:gap-6">
            <div><h4 className="font-semibold text-ink">How close is the fit?</h4>
              <p>OpenCV minimises the squared distances between detected corners and predicted pixels. RMS reprojection error summarises those distances over all N detected corners. Lower values indicate a closer fit to the photos you used.</p></div>
            <Formula expression={tex`\mathrm{RMS}=\sqrt{\frac{1}{N}\sum_{i=1}^N\left\lVert\mathbf p_i-\hat{\mathbf p}_i\right\rVert^2}`} />
          </div>
        </div>
      </details>
    </div>
  );
});
