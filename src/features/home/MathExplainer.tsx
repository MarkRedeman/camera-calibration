function PinholeDiagram() {
  return (
    <svg
      viewBox="0 0 420 170"
      className="h-auto w-full"
      role="img"
      aria-label="A 3D point on the board travels through the camera centre and lands on the image plane at pixel u, v."
    >
      <g className="text-signal-300/35">
        <line x1="30" y1="96" x2="392" y2="96" stroke="currentColor" strokeDasharray="3 7" />
      </g>

      <g className="text-mist-400">
        <line x1="150" y1="26" x2="150" y2="166" stroke="currentColor" strokeWidth="1.5" />
        <text x="150" y="17" textAnchor="middle" className="fill-current font-mono text-[9px] uppercase tracking-[0.12em]">
          image plane
        </text>
      </g>

      <g className="text-signal-300/80">
        <line x1="40" y1="96" x2="370" y2="48" stroke="currentColor" strokeWidth="1.5" />
      </g>
      <g className="text-amber-glow">
        <line x1="40" y1="96" x2="370" y2="144" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" opacity="0.55" />
      </g>

      <g className="text-mist-200">
        <rect x="360" y="34" width="18" height="124" rx="1.5" fill="currentColor" opacity="0.1" stroke="currentColor" strokeWidth="1.2" />
      </g>
      <g className="text-mist-300">
        <circle cx="40" cy="96" r="4.5" fill="currentColor" />
        <circle cx="369" cy="48" r="4" fill="currentColor" />
      </g>
      <g className="text-signal-300">
        <circle cx="150" cy="89" r="5" fill="currentColor" stroke="#02152b" strokeWidth="2" />
      </g>

      <g className="fill-mist-400 font-mono text-[9px]">
        <text x="26" y="120">camera centre</text>
        <text x="160" y="106">pixel (u, v)</text>
        <text x="344" y="26" textAnchor="end">
          board point (X, Y, Z)
        </text>
      </g>
    </svg>
  );
}

function PoseDiagram() {
  return (
    <svg
      viewBox="0 0 420 150"
      className="h-auto w-full"
      role="img"
      aria-label="A board coordinate frame is rotated and translated by R and t into the camera coordinate frame."
    >
      <g className="text-signal-300/45">
        <path d="M150 82 H268" fill="none" stroke="currentColor" strokeWidth="1.5" strokeDasharray="4 5" />
        <path d="M262 77 L269 82 L262 87" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </g>
      <g className="fill-signal-300 font-mono text-[9px]">
        <text x="208" y="72" textAnchor="middle">
          R, t
        </text>
      </g>

      <g className="text-mist-300" strokeWidth="1.4" fill="none">
        <line x1="76" y1="112" x2="76" y2="58" stroke="currentColor" />
        <line x1="76" y1="112" x2="130" y2="112" stroke="currentColor" />
        <line x1="76" y1="112" x2="54" y2="130" stroke="currentColor" opacity="0.55" />
      </g>
      <g className="text-signal-300">
        <line x1="76" y1="112" x2="76" y2="54" stroke="currentColor" strokeWidth="2" />
        <line x1="76" y1="112" x2="136" y2="112" stroke="currentColor" strokeWidth="2" />
        <line x1="76" y1="112" x2="48" y2="134" stroke="currentColor" strokeWidth="2" opacity="0.55" />
        <circle cx="76" cy="112" r="4" fill="currentColor" />
      </g>
      <g className="fill-mist-400 font-mono text-[9px]">
        <text x="76" y="30" textAnchor="middle">
          board frame (mm)
        </text>
      </g>

      <g className="text-signal-300">
        <line x1="330" y1="112" x2="330" y2="54" stroke="currentColor" strokeWidth="2" />
        <line x1="330" y1="112" x2="390" y2="112" stroke="currentColor" strokeWidth="2" />
        <line x1="330" y1="112" x2="302" y2="134" stroke="currentColor" strokeWidth="2" opacity="0.55" />
        <circle cx="330" cy="112" r="4" fill="currentColor" />
      </g>
      <g className="fill-mist-400 font-mono text-[9px]">
        <text x="330" y="30" textAnchor="middle">
          camera frame
        </text>
      </g>
    </svg>
  );
}

const equationCell = 'whitespace-normal';

export function MathExplainer() {
  return (
    <section aria-labelledby="math-heading" className="border-t border-signal-300/15 pt-10 sm:pt-14">
      <div className="max-w-3xl">
        <h2 id="math-heading" className="text-balance text-2xl font-semibold tracking-[-0.02em] text-mist-100 sm:text-3xl">
          The math behind the solve
        </h2>
        <p className="mt-3 text-sm leading-6 text-mist-400 sm:text-base sm:leading-7">
          A camera calibration separates two questions. How does this lens map light onto pixels? That is the set of{' '}
          <strong className="font-medium text-mist-200">intrinsics</strong>. And where was the board relative to the camera
          in each photo? Those are the <strong className="font-medium text-mist-200">extrinsics</strong>. Both come from
          the same pinhole model.
        </p>
      </div>

      <div className="mt-8 grid gap-5 lg:grid-cols-2">
        <article className="panel min-w-0 space-y-5 p-5 sm:p-6">
          <div>
            <p className="text-xs font-medium text-signal-300">Intrinsics</p>
            <h3 className="mt-1 text-lg font-semibold tracking-[-0.01em] text-mist-100">How the lens maps light to pixels</h3>
          </div>

          <div className="blueprint-well rounded-[4px] border border-signal-300/15 p-4 sm:p-5">
            <PinholeDiagram />
          </div>

          <p className="text-sm leading-6 text-mist-400">
            A point in camera coordinates <span className="font-mono text-xs text-mist-200">(X, Y, Z)</span> is scaled by
            depth, distorted by the lens, then shifted into pixel coordinates by the camera matrix{' '}
            <span className="font-mono text-xs text-mist-200">K</span>:
          </p>

          <div className="overflow-x-auto rounded-[4px] border border-signal-300/15 bg-ink-950/40 p-4 font-mono text-xs leading-6 text-mist-200 sm:text-[0.8rem]">
            <p className={equationCell}>s · [u, v, 1]ᵀ = K · [R | t] · [X, Y, Z, 1]ᵀ</p>
            <div className="mt-3 flex items-center gap-3">
              <span className="text-mist-400">K =</span>
              <span className="grid grid-cols-3 gap-x-4 gap-y-1 border-l-2 border-r-2 border-signal-300/25 px-2">
                <span>fx</span>
                <span className="text-mist-500">0</span>
                <span>cx</span>
                <span className="text-mist-500">0</span>
                <span>fy</span>
                <span>cy</span>
                <span className="text-mist-500">0</span>
                <span className="text-mist-500">0</span>
                <span>1</span>
              </span>
            </div>
          </div>

          <p className="text-sm leading-6 text-mist-400">
            <strong className="font-medium text-mist-200">fx, fy</strong> are the focal length in pixels,{' '}
            <strong className="font-medium text-mist-200">cx, cy</strong> the principal point where the optical axis meets
            the sensor. For a normalized point <span className="font-mono text-xs text-mist-200">x = X/Z</span> and{' '}
            <span className="font-mono text-xs text-mist-200">y = Y/Z</span>, with{' '}
            <span className="font-mono text-xs text-mist-200">r² = x² + y²</span>, OpenCV applies:
          </p>

          <div className="overflow-x-auto rounded-[4px] border border-signal-300/15 bg-ink-950/40 p-4 font-mono text-[0.7rem] leading-6 text-mist-200 sm:text-xs">
            <p className={equationCell}>x_d = x(1 + k₁r² + k₂r⁴ + k₃r⁶) + 2p₁xy + p₂(r² + 2x²)</p>
            <p className={equationCell}>y_d = y(1 + k₁r² + k₂r⁴ + k₃r⁶) + p₁(r² + 2y²) + 2p₂xy</p>
            <p className="mt-2 text-mist-400">u = fx · x_d + cx &nbsp;&nbsp; v = fy · y_d + cy</p>
          </div>

          <p className="text-sm leading-6 text-mist-400">
            The <span className="font-mono text-xs text-mist-200">k</span> terms bend a straight line into a barrel or
            pincushion; the <span className="font-mono text-xs text-mist-200">p</span> terms account for a lens that is
            slightly tilted against the sensor. The standard model fits five coefficients{' '}
            <span className="font-mono text-xs text-mist-200">(k₁, k₂, p₁, p₂, k₃)</span>; the rational model adds{' '}
            <span className="font-mono text-xs text-mist-200">k₄, k₅, k₆</span> for very wide lenses.
          </p>
        </article>

        <article className="panel min-w-0 space-y-5 p-5 sm:p-6">
          <div>
            <p className="text-xs font-medium text-signal-300">Extrinsics</p>
            <h3 className="mt-1 text-lg font-semibold tracking-[-0.01em] text-mist-100">Where the board was in each photo</h3>
          </div>

          <div className="blueprint-well rounded-[4px] border border-signal-300/15 p-4 sm:p-5">
            <PoseDiagram />
          </div>

          <p className="text-sm leading-6 text-mist-400">
            Each photo gets one rigid pose: a rotation <span className="font-mono text-xs text-mist-200">R</span> and a
            translation <span className="font-mono text-xs text-mist-200">t</span> that move a board point into the camera
            frame.
          </p>

          <div className="overflow-x-auto rounded-[4px] border border-signal-300/15 bg-ink-950/40 p-4 font-mono text-xs leading-6 text-mist-200 sm:text-[0.8rem]">
            <p className={equationCell}>X_cam = R · X_board + t</p>
          </div>

          <p className="text-sm leading-6 text-mist-400">
            The board is flat, so its points live on a plane with{' '}
            <span className="font-mono text-xs text-mist-200">Z = 0</span>: a corner at column{' '}
            <span className="font-mono text-xs text-mist-200">c</span>, row{' '}
            <span className="font-mono text-xs text-mist-200">r</span> is{' '}
            <span className="font-mono text-xs text-mist-200">(c·s, r·s, 0)</span>, where{' '}
            <span className="font-mono text-xs text-mist-200">s</span> is the square size in millimetres. That is why{' '}
            <span className="font-mono text-xs text-mist-200">t</span> comes out in millimetres, and why entering the true
            printed square size matters.
          </p>

          <p className="text-sm leading-6 text-mist-400">
            OpenCV reports the rotation as a compact vector{' '}
            <span className="font-mono text-xs text-mist-200">rvec</span> and converts it to{' '}
            <span className="font-mono text-xs text-mist-200">R</span> with Rodrigues&apos; formula. The board pose in the
            camera is <span className="font-mono text-xs text-mist-200">[R | t]</span>; its inverse is the camera pose in
            the board frame, with camera centre{' '}
            <span className="font-mono text-xs text-mist-200">C = −Rᵀt</span>. A single camera has no absolute world pose
            until you pin one view as the reference frame.
          </p>
        </article>
      </div>

      <div className="mt-5 grid gap-5 rounded-[4px] border border-signal-300/15 bg-ink-950/35 p-5 sm:p-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:items-center">
        <div className="min-w-0">
          <h3 className="text-lg font-semibold tracking-[-0.01em] text-mist-100">How the solver finds them</h3>
          <p className="mt-2 text-sm leading-6 text-mist-400">
            Every detected corner gives a known 3D point on the board and its observed 2D pixel. The solver adjusts the
            camera parameters and every view pose together to make the reprojected corners land as close as possible to
            the detected ones.
          </p>
        </div>
        <div className="min-w-0 overflow-x-auto rounded-[4px] border border-signal-300/15 bg-ink-950/40 p-4 font-mono text-xs leading-6 text-mist-200">
          <p className={equationCell}>
            min<sub className="text-mist-400">K, D, Rᵢ, tᵢ</sub> &nbsp;Σᵢ Σⱼ ‖ pᵢⱼ − π(K, D, Rᵢ, tᵢ, Xⱼ) ‖²
          </p>
          <p className="mt-3 text-mist-400">
            RMS = √( mean squared pixel error )
          </p>
        </div>
      </div>

      <p className="mt-5 max-w-4xl text-sm leading-6 text-mist-500">
        OpenCV solves this nonlinear least-squares problem with Levenberg–Marquardt refinement. One view cannot separate
        focal length from a flat board, so the app asks for many differently tilted and positioned views; more spread views
        make <span className="font-mono text-xs text-mist-400">fx, fy</span> and the distortion terms better constrained.
      </p>
    </section>
  );
}
