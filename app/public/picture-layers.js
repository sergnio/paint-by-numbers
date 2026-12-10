const HIGHLIGHT = [255, 210, 63];
const MISSING = [255, 0, 200];
const DIM = 0.3;
const TINT = 0.35;
const MISSING_TINT = 0.5;
const PICKED_TINT = 0.45;

const glslColor = (rgb) => `vec3(${rgb.map((c) => (c / 255).toFixed(6)).join(", ")})`;

const VERTEX = `#version 300 es
void main() {
  vec2 corner = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(corner, 0.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision highp float;
precision highp usampler2D;
uniform sampler2D photo;
uniform sampler2D finished;
uniform usampler2D labels;
uniform vec2 view;
uniform bool showFinished;
uniform int mode;
uniform int number;
uniform bool showMissing;
out vec4 color;

uint labelAt(ivec2 p) { return texelFetch(labels, p, 0).r; }

// Catmull-Rom stretch, close to the browser's high-quality image scaling.
vec3 stretched(sampler2D image, vec2 uv) {
  ivec2 size = textureSize(image, 0);
  vec2 x = uv * vec2(size) - 0.5;
  vec2 i = floor(x), f = x - i;
  vec2 w[4] = vec2[4](f * (-0.5 + f * (1.0 - 0.5 * f)), 1.0 + f * f * (-2.5 + 1.5 * f), f * (0.5 + f * (2.0 - 1.5 * f)), f * f * (-0.5 + 0.5 * f));
  vec3 sum = vec3(0.0);
  for (int dy = 0; dy < 4; dy++) for (int dx = 0; dx < 4; dx++) {
    ivec2 at = clamp(ivec2(i) + ivec2(dx - 1, dy - 1), ivec2(0), size - 1);
    sum += texelFetch(image, at, 0).rgb * w[dx].x * w[dy].y;
  }
  return clamp(sum, 0.0, 1.0);
}

bool isEdge(ivec2 p, ivec2 size, uint n) {
  return (p.x > 0 && labelAt(p - ivec2(1, 0)) != n) ||
    (p.x < size.x - 1 && labelAt(p + ivec2(1, 0)) != n) ||
    p.y == 0 || labelAt(p - ivec2(0, 1)) != n ||
    p.y == size.y - 1 || labelAt(p + ivec2(0, 1)) != n;
}

void main() {
  ivec2 size = textureSize(labels, 0);
  ivec2 p = ivec2(vec2(gl_FragCoord.x, view.y - gl_FragCoord.y) / view * vec2(size));
  // The kit printed the finished picture stretched to the 4:5 canvas, so stretching it the same way lines it up.
  vec3 src = showFinished ? stretched(finished, (vec2(p) + 0.5) / vec2(size)) : texelFetch(photo, p, 0).rgb;
  uint label = labelAt(p);
  uint n = uint(max(number, 0));
  vec3 rgb = src;
  if (mode == 1 && number > 0) {
    if (label != n) rgb = src * ${DIM};
    else if (isEdge(p, size, n)) rgb = ${glslColor(HIGHLIGHT)};
    else rgb = mix(src, ${glslColor(HIGHLIGHT)}, ${TINT});
  } else if (mode == 2) {
    if (label == 0u && showMissing) rgb = mix(src, ${glslColor(MISSING)}, ${MISSING_TINT});
    else if (number > 0 && label == n) rgb = mix(src, ${glslColor(HIGHLIGHT)}, ${PICKED_TINT});
  }
  color = vec4(rgb, 1.0);
}`;

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
  return shader;
}

function texture(gl, unit, filter) {
  const handle = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, handle);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return handle;
}

// Draws the photo or finished picture with the picked number highlighted (Find) or tinted (Edit) on the GPU.
export function createPictureRenderer(canvas, { width, height, image, finishedImage, labels }, { onRestored }) {
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("This browser cannot draw it because WebGL 2 is off or unsupported. Try a current Safari, Chrome or Firefox.");
  let uniforms = null;
  let labelTexture = null;

  function setUp() {
    const program = gl.createProgram();
    gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX));
    gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    uniforms = Object.fromEntries(
      ["photo", "finished", "labels", "view", "showFinished", "mode", "number", "showMissing"].map((name) => [name, gl.getUniformLocation(program, name)]),
    );
    texture(gl, 0, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, image);
    texture(gl, 1, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, finishedImage);
    labelTexture = texture(gl, 2, gl.NEAREST);
    uploadLabels(labels);
    gl.uniform1i(uniforms.photo, 0);
    gl.uniform1i(uniforms.finished, 1);
    gl.uniform1i(uniforms.labels, 2);
  }

  function uploadLabels(next) {
    labels = next;
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, labelTexture);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8UI, width, height, 0, gl.RED_INTEGER, gl.UNSIGNED_BYTE, labels);
  }

  function draw(view) {
    if (gl.isContextLost()) return;
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform2f(uniforms.view, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.uniform1i(uniforms.showFinished, view.finished);
    gl.uniform1i(uniforms.mode, { find: 1, edit: 2 }[view.mode]);
    gl.uniform1i(uniforms.number, view.number ?? 0);
    gl.uniform1i(uniforms.showMissing, view.showMissing);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // Phones drop GPU contexts when memory runs low, so rebuild once the browser gives one back and let the app redraw.
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => {
    setUp();
    onRestored();
  });

  setUp();
  return { draw, setLabels: uploadLabels };
}

export const STROKE_COLORS = { paint: HIGHLIGHT, erase: MISSING };
