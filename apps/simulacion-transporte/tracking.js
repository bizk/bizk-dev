import * as T from "three";
import {
  kinds,
  sampleStreet,
  samplePassenger,
  sampleTransit,
  wrap,
} from "./mobility.js";
const $ = (s) => document.querySelector(s);
export function tracker(
  camera,
  controls,
  canvas,
  play,
  setTime,
  getTime,
  invalidate,
) {
  const panel = $("#trip"),
    marker = $("#marker"),
    v = new T.Vector3();
  let selected = null,
    following = false,
    down,
    elapsed = 0;
  let visible = [];
  function project(a) {
    v.set(a.x, a.y, a.z).project(camera);
    return [((1 + v.x) * innerWidth) / 2, ((1 - v.y) * innerHeight) / 2, v.z];
  }
  function nearest(x, y, mode) {
    let best = mode == null ? 13 : Infinity,
      result;
    for (const a of visible) {
      if (mode != null && (mode < 0 ? a.vehicle?.m !== -mode : mode !== a.m))
        continue;
      const [px, py, z] = project(a);
      if (
        Math.abs(z) > 1 ||
        px < 0 ||
        px > innerWidth ||
        py < 0 ||
        py > innerHeight
      )
        continue;
      if (mode != null && (py < 70 || py > innerHeight - 125)) continue;
      const halfWidth =
        a.groupWidth && mode == null
          ? (a.groupWidth * innerHeight * camera.projectionMatrix.elements[5]) /
            (4 *
              Math.max(
                0.01,
                -v.set(a.x, a.y, a.z).applyMatrix4(camera.matrixWorldInverse).z,
              ))
          : 0;
      const dist =
        Math.hypot(Math.max(0, Math.abs(px - x) - halfWidth), py - y) +
        (mode === 3 && a.transfer ? 10000 : 0);
      if (dist < best) {
        best = dist;
        result = a;
      }
    }
    return result;
  }
  function select(a) {
    if (!a) return;
    selected = a;
    if (a.transfer) play(false);
    following = false;
    panel.hidden = false;
    if (innerWidth < 700 && !$("#body").hidden) $("#collapse").click();
    show(a);
    invalidate();
  }
  function show(a) {
    const name = a.transfer || kinds[a.m];
    $("#identity").textContent = name + " #" + a.id;
    $("#route").textContent =
      (a.m === 1 ? "B" + String(a.r.number).padStart(2, "0") + " · " : "") +
      a.r.name;
    $("#load").textContent =
      a.m === 3 ? "1 persona" : a.load + " / " + a.capacity + " pasajeros";
    const fraction = Math.min(
      1,
      a.elapsed / (a.burning ? a.call.at + a.r.dwell : a.duration),
    );
    $("#progress").value = fraction;
    $("#amount").textContent = Math.floor(fraction * 100) + "%";
    $("#journey").textContent = a.run
      ? kinds[a.vehicle.m] +
        " #" +
        a.vehicle.id +
        " · " +
        a.board.stop.name +
        " → " +
        a.exit.stop.name
      : a.calls
        ? a.calls[0].stop.name + " → " + a.calls.at(-1).stop.name
        : (a.len * 100).toFixed(0) +
          " m · " +
          (a.m === 3 ? "A pie al edificio" : "En auto al garaje");
    $("#event").textContent =
      fraction >= 1
        ? a.inside
          ? a.m === 0
            ? "Estacionado en el garaje"
            : "Dentro del edificio"
          : "Viaje finalizado"
        : a.phase ||
          (a.calls
            ? !a.next || a.progress < 1
              ? a.call.stop.name +
                " · " +
                (a.call.off === 1 ? "Baja 1" : "Bajan " + a.call.off) +
                " / " +
                (a.call.on === 1 ? "sube 1" : "suben " + a.call.on)
              : "Próxima parada · " + a.next?.stop.name
            : following
              ? "Siguiendo el viaje"
              : "Seleccionado");
    $("#follow").textContent = following ? "Dejar de seguir" : "Seguir";
    $("#follow").disabled = !following && fraction >= 1;
  }
  function close() {
    following = false;
    selected = null;
    panel.hidden = marker.hidden = true;
    invalidate();
  }
  function follow(replay) {
    if (following && !replay) {
      close();
      return;
    }
    const a = selected;
    if (!a) return;
    elapsed = replay ? 0 : a.elapsed;
    selected = { ...a, original: a.original || a };
    selected.start = a.start ?? getTime() - a.elapsed;
    following = true;
    setTime(wrap(selected.start + elapsed));
    const door = a.destination;
    const cameraOffset = door
      ? new T.Vector3(
          -door.side * Math.cos(door.angle) * 1.5,
          3.9,
          door.side * Math.sin(door.angle) * 1.5,
        )
      : new T.Vector3(1.8, 4.6, 3.1);
    camera.position.copy(controls.target).add(cameraOffset);
    controls.update();
    play(true);
    invalidate();
  }
  $("#follow").onclick = () => follow(false);
  $("#replay").onclick = () => follow(true);
  $("#dismiss").onclick = close;
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape") close();
  });
  canvas.addEventListener("pointerdown", (e) => {
    down = [e.clientX, e.clientY];
  });
  canvas.addEventListener("pointerup", (e) => {
    if (
      !down ||
      e.button !== 0 ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
    )
      return;
    const picked = nearest(e.clientX, e.clientY);
    if (picked) select(picked);
  });
  for (const [i, b] of [...document.querySelectorAll(".pick")].entries()) {
    b.onclick = () => {
      const picked = nearest(
        innerWidth / 2,
        innerHeight / 2,
        [0, 1, 2, 3, -1, -2, 4, 5, -4, -5][i],
      );
      if (picked) select(picked);
      else {
        $("#notice").textContent =
          "No se ve en el mapa. Acercate o revisá las capas.";
        setTimeout(() => ($("#notice").textContent = ""), 3000);
      }
    };
  }
  function step(dt) {
    if (!following) return;
    const a = selected;
    elapsed = a.burning ? elapsed + dt : Math.min(a.duration, elapsed + dt);
    a.elapsed = elapsed;
    if (a.run) samplePassenger(a, elapsed);
    else if (a.calls) sampleTransit(a, elapsed, a.reverse, a.start);
    else sampleStreet(a, elapsed, a.reverse);
    setTime(wrap(a.start + elapsed));
    const delta = new T.Vector3(a.x, 0, a.z).sub(controls.target);
    camera.position.add(delta);
    controls.target.add(delta);
    controls.update();
    if (elapsed >= a.duration || (a.burning && a.progress === 1)) {
      following = false;
      play(false);
      invalidate();
    }
  }
  function update(items) {
    visible = items;
    if (!selected) return;
    if (!selected.original && !visible.includes(selected)) {
      if (selected.run) {
        const t = wrap(getTime() - selected.start);
        samplePassenger(selected, Math.min(selected.duration, t));
      } else return close();
    }
    show(selected);
    const [x, y, z] = project(selected);
    marker.hidden = selected.inside || Math.abs(z) > 1;
    marker.style.left = x + "px";
    marker.style.top = y + "px";
  }
  return {
    update,
    step,
    close,
    get current() {
      return selected;
    },
    get subject() {
      return selected?.original ? selected : null;
    },
    get following() {
      return following;
    },
  };
}
