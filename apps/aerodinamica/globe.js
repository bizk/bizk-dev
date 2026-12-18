import * as T from "three";

// Orthographic projection of the direction sphere in the scene camera's frame.
export function globe(canvas, camera, change) {
  const ctx = canvas.getContext("2d");
  canvas.width = canvas.height = 480;
  ctx.scale(3, 3);
  ctx.translate(80, 80);
  const inverse = new T.Quaternion(),
    point = new T.Vector3();
  function project(x, y, z, r = 58) {
    point.set(x, y, z).applyQuaternion(inverse);
    return [point.x * r, -point.y * r, point.z];
  }
  function ring(fn, color, width) {
    for (const front of [false, true]) {
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i <= 128; i++) {
        const [x, y, z] = fn((i * Math.PI) / 64);
        if (z >= 0 !== front) {
          drawing = false;
          continue;
        }
        if (drawing) ctx.lineTo(x, y);
        else ctx.moveTo(x, y);
        drawing = true;
      }
      ctx.strokeStyle = front ? color : "#d4e1ef";
      ctx.lineWidth = front ? width : 0.8;
      ctx.setLineDash(front ? [] : [2, 3]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
  return (angle, elevation) => {
    inverse.copy(camera.quaternion).invert();
    const a = (angle * Math.PI) / 180,
      e = (elevation * Math.PI) / 180;
    ctx.clearRect(-80, -80, 160, 160);
    const fill = ctx.createRadialGradient(-16, -23, 4, 0, 0, 60);
    fill.addColorStop(0, "#fff");
    fill.addColorStop(1, "#e2effb");
    ctx.fillStyle = fill;
    ctx.strokeStyle = "#b2cde4";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    for (const l of [0, Math.PI / 2])
      ring(
        (t) =>
          project(
            Math.sin(l) * Math.cos(t),
            Math.sin(t),
            -Math.cos(l) * Math.cos(t),
          ),
        "#aac6e0",
        0.9,
      );
    ring((t) => project(Math.sin(t), 0, -Math.cos(t)), "#558aba", 1.4);
    const meridian = (t) =>
      project(
        Math.sin(a) * Math.cos(t),
        Math.sin(t),
        -Math.cos(a) * Math.cos(t),
      );
    ring(meridian, "#1985c9", 1.5);
    ctx.font = "600 11px sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    for (let i = 0; i < 4; i++) {
      const [x, y] = project(
        Math.sin((i * Math.PI) / 2),
        0,
        -Math.cos((i * Math.PI) / 2),
        72,
      );
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#335678";
      ctx.strokeText("NESO"[i], x, y);
      ctx.fillText("NESO"[i], x, y);
    }
    const [x, y, z] = meridian(e);
    ctx.save();
    ctx.rotate(Math.atan2(y, x));
    const r = Math.hypot(x, y);
    ctx.fillStyle = ctx.strokeStyle = "#006fbb";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(r, 0);
    ctx.lineTo(-r * 0.75, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-r * 0.75 - 6, 0);
    ctx.lineTo(-r * 0.75 + 5, -6);
    ctx.lineTo(-r * 0.75 + 5, 6);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(r, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = z >= 0 ? "#006fbb" : "#fff";
    ctx.fill();
    ctx.strokeStyle = z >= 0 ? "white" : "#006fbb";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
    canvas.onpointerdown = (event) => {
      canvas.setPointerCapture(event.pointerId);
      const { clientX, clientY } = event;
      canvas.onpointermove = (move) => {
        if (!canvas.hasPointerCapture(move.pointerId)) return;
        change(
          ((Math.round(angle - (move.clientX - clientX) * 1.6) % 360) + 360) %
            360,
          Math.min(
            90,
            Math.max(-90, Math.round(elevation + move.clientY - clientY)),
          ),
        );
      };
    };
  };
}
