// ============================================================
// Resolutionize — Filter Definitions
// SVG filter templates + color grading presets
// Applied directly to <video> elements via CSS filter property
// ============================================================

var RESOLUTIONIZE_FILTERS = window.RESOLUTIONIZE_FILTERS || (() => {

  // Identity color matrix (20 values for feColorMatrix type="matrix")
  const IDENTITY = [
    1, 0, 0, 0, 0,
    0, 1, 0, 0, 0,
    0, 0, 1, 0, 0,
    0, 0, 0, 1, 0
  ];

  // Color grading presets — each is a 4x5 matrix (20 values)
  const COLOR_PRESETS = {
    // 0 = No color grade (identity)
    0: [...IDENTITY],

    // 1 = Cinematic: Teal shadows + Orange/Amber highlights, lifted blacks
    1: [
       1.12,  0.06, -0.08,  0,  0.025,
      -0.04,  1.08,  0.03,  0,  0.015,
      -0.10,  0.05,  1.18,  0,  0.055,
       0,     0,     0,     1,  0
    ],

    // 2 = Vivid: Punchy saturated colors, deep blacks
    2: [
       1.22, -0.07, -0.05,  0, -0.035,
      -0.05,  1.18, -0.07,  0, -0.025,
      -0.07, -0.05,  1.28,  0, -0.045,
       0,     0,     0,     1,  0
    ],

    // 3 = Natural: Very subtle warmth, balanced enhancement
    3: [
       1.05,  0.03, -0.02,  0,  0.012,
       0.01,  1.04,  0.01,  0,  0.008,
      -0.02,  0.01,  1.04,  0,  0.015,
       0,     0,     0,     1,  0
    ]
  };

  /**
   * Interpolate between identity matrix and target preset based on intensity
   * @param {number} mode - Color grade mode (0-3)
   * @param {number} intensity - 0 to 100
   * @returns {string} Space-separated matrix values for feColorMatrix
   */
  function getColorMatrix(mode, intensity) {
    const target = COLOR_PRESETS[mode] || COLOR_PRESETS[0];
    const t = Math.max(0, Math.min(1, intensity / 100));

    return IDENTITY.map((identVal, i) => {
      return identVal + (target[i] - identVal) * t;
    }).map(v => v.toFixed(5)).join(' ');
  }

  /**
   * Generate sharpening convolution kernel for feConvolveMatrix
   * Uses unsharp mask pattern: center = 1+4s, cross = -s
   * @param {number} sharpness - 0 to 100
   * @param {number} intensity - 0 to 100
   * @returns {string} Space-separated 3x3 kernel matrix
   */
  function getSharpenKernel(sharpness, intensity) {
    const s = (sharpness / 100) * 1.5 * (intensity / 100);
    const center = (1 + 4 * s).toFixed(4);
    const cross = (-s).toFixed(4);
    return `0 ${cross} 0 ${cross} ${center} ${cross} 0 ${cross} 0`;
  }

  /**
   * Generate the SVG filter element HTML to inject into the page
   * Filter primitives have IDs so they can be dynamically updated
   */
  function getSVGFilterHTML() {
    return `
      <svg xmlns="http://www.w3.org/2000/svg" width="0" height="0"
           style="position:absolute;width:0;height:0;overflow:hidden;pointer-events:none">
        <defs>
          <filter id="resolutionize-filter"
                  x="-2%" y="-2%" width="104%" height="104%"
                  color-interpolation-filters="sRGB">

            <!-- Stage 1: Noise Reduction (Gaussian blur + arithmetic blend) -->
            <feGaussianBlur in="SourceGraphic"
                            stdDeviation="0"
                            result="nr_blur"
                            id="resolutionize-nr-blur"/>
            <feComposite in="SourceGraphic" in2="nr_blur"
                         operator="arithmetic"
                         k1="0" k2="1" k3="0" k4="0"
                         result="denoised"
                         id="resolutionize-nr-blend"/>

            <!-- Stage 2: Sharpening (3x3 convolution matrix) -->
            <feConvolveMatrix in="denoised"
                              order="3"
                              kernelMatrix="0 -0.5 0 -0.5 3 -0.5 0 -0.5 0"
                              divisor="1"
                              bias="0"
                              targetX="1" targetY="1"
                              edgeMode="duplicate"
                              preserveAlpha="true"
                              result="sharpened"
                              id="resolutionize-sharpen"/>

            <!-- Stage 3: Color Grading (5x4 color matrix transform) -->
            <feColorMatrix in="sharpened"
                           type="matrix"
                           values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"
                           result="graded"
                           id="resolutionize-colorgrade"/>
          </filter>
        </defs>
      </svg>
    `;
  }

  return {
    getColorMatrix,
    getSharpenKernel,
    getSVGFilterHTML,
    IDENTITY,
    COLOR_PRESETS
  };

})();

window.RESOLUTIONIZE_FILTERS = RESOLUTIONIZE_FILTERS;
