import {
  fireSchedule,
  incidentAt,
  cancelled,
  tramOpen,
  tramClose,
} from "./incidents.js";
import { doorNear } from "./frontage.js";
import { enter, sampleStreet, streetActive } from "./street-motion.js";
export { sampleStreet } from "./street-motion.js";
import { roads, route, locate } from "./network.js";
import { stops, routes, profile, services } from "./flows.js";
import stations from "./stations.json" with { type: "json" };
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const wrap = (t) => ((t % 1440) + 1440) % 1440;
const bin = (t) => Math.floor(wrap(t) / 15);
export const kinds = [
  "Auto",
  "Colectivo",
  "Subte",
  "Peatón",
  "Trambús",
  "Tren",
];
export function createMobility(rand) {
  const fleets = kinds.map(() => []);
  function add(m, r, duration, offset, capacity) {
    const a = {
      m,
      r,
      duration,
      offset,
      capacity,
      id: fleets[m].length + 1,
      active: false,
      y: [0.064, 0.095, -0.25, 0.1, 0.1, 0.12][m],
    };
    fleets[m].push(a);
    return a;
  }
  const rail = stops.filter((s) => s.mode === 2);
  for (const [key, list] of Object.entries(stations)) {
    const r = route(
      "Línea " + key,
      list.map(([, x, z]) => [x, z]),
    );
    r.key = key;
    r.stations = rail
      .filter((s) => s.line === key)
      .map((s, i) => ({ ...s, d: r.ends[i], name: list[i][0] }));
    for (const station of r.stations) station.access = accessStreets(station);
    createService(2, r, 5.25, 0.42, 1000);
  }
  for (const r of services) {
    r.stations = r.stations.map((s) => ({ ...s, access: accessStreets(s) }));
    createService(
      r.mode,
      r,
      r.mode === 4 ? 4.2 : 8,
      r.mode === 4 ? 0.35 : 0.65,
      r.capacity,
    );
  }
  routes.forEach((r, index) => {
    r.number = index + 1;
    r.stations.forEach((s, i) => (s.name = "Parada " + (i + 1)));
    createService(1, r, 3.7, 0.32, 80);
  });
  function createService(m, r, speed, dwell, capacity) {
    r.dwell = dwell;
    r.speed = speed;
    r.duration = r.length / speed + r.stations.length * dwell;
    r.count = Math.ceil(
      (r.duration * 2) / (r.headway ?? (m === 2 ? 3.1 : 4.4)),
    );
    for (let i = 0; i < r.count; i++)
      add(m, r, r.duration, (i * 2 * r.duration) / r.count, capacity);
  }
  const candidates = roads.filter(
    (r) =>
      r.length > 1.5 &&
      r.doors.length > 1 &&
      r.doors.at(-1).d - r.doors[0].d > 0.5,
  );
  for (const m of [0, 3]) {
    const walk = m === 3,
      weights = [];
    let total = 0;
    for (const r of candidates) {
      const p = locate(r, r.length / 2);
      const near = rail.some((s) => Math.hypot(s.x - p.x, s.z - p.z) < 4);
      r.central = Math.exp(-Math.hypot(p.x, p.z) / 24);
      total +=
        r.length *
        (walk
          ? r.kind === 3
            ? 0
            : (r.density / 16000) * (near ? 2.6 : 1) * (r.kind === 0 ? 2 : 1)
          : r.kind === 0
            ? 0
            : r.kind === 2
              ? 2
              : 1);
      weights.push(total);
    }
    for (let i = 0; i < (walk ? 17000 : 14000); i++) {
      let lo = 0,
        hi = candidates.length - 1;
      const v = rand() * total;
      while (lo < hi) {
        let mid = (lo + hi) >> 1;
        if (weights[mid] < v) lo = mid + 1;
        else hi = mid;
      }
      const r = candidates[lo],
        len = Math.min(r.length, walk ? 2 + rand() * 8 : 7 + rand() * 50);
      const from = rand() * (r.length - len);
      let first = doorNear(r, from),
        last = doorNear(r, from + len);
      if (last.d - first.d < 0.45) {
        first = r.doors[0];
        last = r.doors.at(-1);
      }
      const approach = walk ? 0.32 : 0.24;
      const duration =
        (last.d - first.d) / (walk ? 0.65 + rand() * 0.32 : 3 + rand() * 3) +
        approach * 2;
      const a = add(m, r, duration, rand() * duration * 2, walk ? 1 : 5);
      a.first = first;
      a.last = last;
      a.approach = approach;
      a.from = first.d;
      a.len = last.d - first.d;
      // The road subpath bounding box is invariant across replays and reversals.
      let x0 = Math.min(first.x, last.x),
        z0 = Math.min(first.z, last.z),
        x1 = Math.max(first.x, last.x),
        z1 = Math.max(first.z, last.z);
      for (let j = 0; j < r.ends.length; j++)
        if (r.ends[j] >= first.d && r.ends[j] <= last.d) {
          const [x, z] = r.points[j];
          x0 = Math.min(x0, x);
          z0 = Math.min(z0, z);
          x1 = Math.max(x1, x);
          z1 = Math.max(z1, z);
        }
      a.bounds = [x0 - 0.7, z0 - 0.7, x1 + 0.7, z1 + 0.7];
      a.load = walk ? 1 : 1 + Math.floor(rand() ** 3 * 5);
      a.threshold = rand();
    }
  }
  fireSchedule(fleets[4]);
  return fleets;
}
function manifest(a, start, rev) {
  const r = a.r;
  const incident = a.incidents?.find((e) => e.start === start)?.index ?? -1;
  const ordered = rev ? [...r.stations].reverse() : r.stations;
  const stationList = incident < 0 ? ordered : ordered.slice(0, incident + 1);
  let load = 0;
  return stationList.map((stop, i) => {
    const d = rev ? r.length - stop.d : stop.d,
      at = d / r.speed + i * r.dwell;
    const b = bin(start + at),
      last = i === stationList.length - 1;
    const departures = (15 * r.count) / (r.duration * 2);
    const off = last
      ? load
      : Math.min(load, Math.round(stop.outs[b] / departures / 2));
    const on = last
      ? 0
      : Math.min(
          a.capacity - load + off,
          Math.round(stop.ins[b] / departures / (i ? 2 : 1)),
        );
    load += on - off;
    return { stop, d, at, on, off, load, fire: i === incident };
  });
}
export function sampleTransit(a, elapsed, reverse, start) {
  const r = a.r;
  if (a.reverse !== reverse || a.start !== start || !a.calls) {
    a.calls = manifest(a, start, reverse);
  }
  a.start = start;
  a.elapsed = elapsed;
  a.reverse = reverse;
  let i = 0;
  while (i + 1 < a.calls.length && a.calls[i + 1].at <= elapsed) i++;
  const c = a.calls[i],
    progress = clamp((elapsed - c.at) / r.dwell, 0, 1);
  a.call = c;
  a.progress = progress;
  a.next = a.calls[i + 1];
  a.burning = c.fire;
  a.load =
    c.load -
    c.on +
    c.off -
    Math.round(c.off * Math.min(1, progress * 2)) +
    Math.round(c.on * Math.max(0, progress * 2 - 1));
  const d = c.fire
    ? c.d
    : Math.min(r.length, c.d + Math.max(0, elapsed - c.at - r.dwell) * r.speed);
  locate(
    r,
    reverse ? r.length - d : d,
    (reverse ? -1 : 1) * (a.m === 1 ? 0.07 : 0.046),
    a,
  );
}
export function advance(a, t) {
  if (a.m === 4) {
    const event = incidentAt(a, t);
    if (event) {
      const minute = t < tramOpen ? t + 1440 : t;
      sampleTransit(
        a,
        event.delay + (minute - event.at),
        event.reverse,
        event.start,
      );
      return;
    }
  }
  const cycle = Math.floor((t + a.offset) / a.duration);
  const reverse = !!(cycle % 2),
    start = cycle * a.duration - a.offset;
  const elapsed = clamp(t - start, 0, a.duration);
  if (a.m === 1 || a.m === 2 || a.m >= 4)
    sampleTransit(a, elapsed, reverse, start);
  else {
    sampleStreet(a, elapsed, reverse);
    a.start = start;
  }
}
export function active(a, t) {
  const b = bin(t);
  if (a.m === 2) return t >= 310 && t < 1435;
  if (a.m === 4) {
    if (incidentAt(a, t)) return true;
    const start =
      Math.floor((t + a.offset) / a.duration) * a.duration - a.offset;
    return t >= tramOpen && t < tramClose && !cancelled(a, start);
  }
  if (a.m === 5) return b >= 20 && b < 95;
  if (a.m === 1) return true;
  return streetActive(a, t, profile[b]);
}
// Assign each boarding rider to an alighting slot, in boarding order.
// Keep adjacent runs for walks that overlap a terminal turnaround.
function serviceRun(vehicle, cycle) {
  const start = cycle * vehicle.duration - vehicle.offset,
    reverse = !!(cycle % 2);
  const calls =
    vehicle.m === 4 && cancelled(vehicle, start)
      ? []
      : manifest(vehicle, start, reverse);
  // Cumulative ranges match each boarding ordinal to its eventual exit.
  // Create passenger objects only near a visible stop and time.
  let arrivals = 0,
    departures = 0;
  for (const c of calls) {
    c.firstOn = arrivals;
    c.firstOff = departures;
    arrivals += c.on;
    departures += c.off;
  }
  return { calls, start, reverse, cycle, people: new Map() };
}
function riderAt(vehicle, run, ordinal) {
  let person = run.people.get(ordinal);
  if (person) return person;
  const board = run.calls.findIndex((c) => c.firstOn + c.on > ordinal);
  const exit = run.calls.findIndex((c) => c.firstOff + c.off > ordinal);
  person = passenger(vehicle, run, {
    board,
    exit,
    ordinal,
    onIndex: ordinal - run.calls[board].firstOn,
    offIndex: ordinal - run.calls[exit].firstOff,
  });
  run.people.set(ordinal, person);
  return person;
}
function passenger(vehicle, run, rider) {
  const r = vehicle.r,
    side = run.reverse ? -1 : 1;
  const board = run.calls[rider.board],
    exit = run.calls[rider.exit];
  const rail = vehicle.m !== 1;
  const id = (vehicle.m * 1000 + vehicle.id) * 10000 + rider.ordinal;
  const f = (id * 0.61803398875) % 1,
    g = (id * 0.317837) % 1;
  const entry = rail
    ? board.stop.access[Math.floor(f * board.stop.access.length)]
    : { road: r, d: board.stop.d };
  const out = rail
    ? exit.stop.access[Math.floor(g * exit.stop.access.length)]
    : { road: r, d: exit.stop.d };
  const origin = doorNear(
    entry.road,
    entry.d + (f < 0.5 ? -1 : 1) * (0.45 + g * 1.35),
    side,
  );
  const destination = doorNear(
    out.road,
    out.d + (g < 0.5 ? -1 : 1) * (0.5 + f * 1.4),
    side,
  );
  const dir = board.stop.d < r.length / 2 ? 1 : -1;
  // Distribuir la espera a lo largo del andén con separaciones irregulares.
  const train = vehicle.m === 5;
  const queue = clamp(
    board.stop.d +
      dir *
        (train
          ? f * 2.65
          : rail
            ? (rider.onIndex % 27) * 0.045
            : 0.035 + (rider.onIndex % 12) * 0.047),
    0,
    r.length,
  );
  const curb =
    side *
    (train
      ? 0.16 + g * g * (0.18 + board.on * 0.0006)
      : rail
        ? 0.15 + Math.floor(rider.onIndex / 27) * 0.038
        : 0.1 + Math.floor(rider.onIndex / 12) * 0.013);
  const stairsIn = rail ? 0.6 + entry.distance / 0.8 : 0;
  const stairsOut = rail ? 0.6 + out.distance / 0.8 : 0;
  const boardAt = board.at + r.dwell * (0.5 + (0.3 * rider.onIndex) / board.on);
  const offAt = exit.at + (r.dwell * 0.29 * rider.offIndex) / exit.off;
  const arrive = board.at - 0.15 - g * 2.4;
  const begin =
    arrive -
    stairsIn -
    0.2 -
    Math.abs((rail ? entry.d : queue) - origin.d) / 0.84;
  const finish =
    offAt + 0.35 + stairsOut + Math.abs(destination.d - out.d) / 0.84;
  return {
    id,
    m: 3,
    r,
    capacity: 1,
    load: 1,
    y: 0.085,
    transfer:
      "Pasajero de " +
      (vehicle.m === 4 ? "Trambús" : kinds[vehicle.m].toLowerCase()),
    entryStreet: entry,
    exitStreet: out,
    stairsIn,
    stairsOut,
    rail,
    vehicle,
    run,
    board,
    queueIndex: rider.onIndex,
    exit,
    origin,
    destination,
    queue,
    curb,
    boardAt,
    offAt,
    arrive,
    begin,
    start: run.start + begin,
    duration: finish - begin,
  };
}
export function samplePassenger(a, elapsed) {
  a.groupWidth = 0;
  a.elapsed = elapsed;
  const u = a.begin + elapsed,
    side = a.run.reverse ? -1 : 1;
  const r = a.r,
    walk = side * 0.115;
  a.inside = false;
  a.entry = 0;
  a.onboard = false;
  a.y = 0.085;
  const station = a.vehicle.m === 2 || a.vehicle.m === 5;
  const platform = a.vehicle.m === 2 ? -0.22 : 0.085;
  const lane = side * (a.rail ? 0.046 : 0.07);
  if (u < a.arrive - a.stairsIn) {
    a.phase = station ? "Caminando a la estación" : "Caminando a la parada";
    const p = clamp(
      (elapsed - 0.2) / (a.arrive - a.stairsIn - a.begin - 0.2 || 1),
      0,
      1,
    );
    locate(
      a.entryStreet.road,
      a.origin.d + ((a.rail ? a.entryStreet.d : a.queue) - a.origin.d) * p,
      (a.rail ? walk : a.curb) +
        (a.origin.front - (a.rail ? walk : a.curb)) *
          Math.max(0, 1 - elapsed / 0.2),
      a,
    );
  } else if (u < a.arrive) {
    a.phase =
      a.vehicle.m === 2
        ? "Bajando al andén"
        : station
          ? "Entrando a la estación"
          : "Llegando a la parada";
    stairs(
      a,
      a.entryStreet,
      walk,
      a.queue,
      a.curb,
      1 - (a.arrive - u) / a.stairsIn,
    );
  } else if (u < a.boardAt) {
    a.y = platform;
    a.phase = "Esperando en " + a.board.stop.name;
    locate(r, a.queue, a.curb, a);
  } else if (u < a.boardAt + 0.06) {
    a.y = platform;
    a.phase = "Subiendo";
    const p = (u - a.boardAt) / 0.06;
    locate(
      r,
      a.queue + (a.board.stop.d - a.queue) * p,
      a.curb + (lane - a.curb) * p,
      a,
    );
  } else if (u < a.offAt) {
    a.phase = "A bordo";
    a.onboard = true;
    const vehicle = {
      r,
      calls: a.run.calls,
      reverse: a.run.reverse,
      start: a.run.start,
      m: a.vehicle.m,
    };
    sampleTransit(vehicle, u, a.run.reverse, a.run.start);
    a.y = a.vehicle.y;
    a.x = vehicle.x;
    a.z = vehicle.z;
    a.angle = vehicle.angle;
  } else if (u < a.offAt + 0.15) {
    a.phase = "Bajando";
    a.y = platform;
    locate(r, a.exit.stop.d, lane + ((walk - lane) * (u - a.offAt)) / 0.15, a);
  } else if (u < a.offAt + 0.15 + a.stairsOut) {
    a.phase = station ? "Saliendo de la estación" : "Saliendo de la parada";
    stairs(
      a,
      a.exitStreet,
      walk,
      a.exit.stop.d,
      walk,
      1 - (u - a.offAt - 0.15) / a.stairsOut,
    );
  } else if (elapsed < a.duration - 0.2) {
    a.phase = station
      ? "Caminando desde la estación"
      : "Caminando desde la parada";
    const d = a.exitStreet.d;
    locate(
      a.exitStreet.road,
      d +
        Math.sign(a.destination.d - d) *
          0.84 *
          (u - a.offAt - 0.15 - a.stairsOut),
      walk,
      a,
    );
  } else {
    a.phase = "Entrando al edificio";
    enter(
      a,
      a.destination,
      walk,
      clamp(1 - (a.duration - elapsed) / 0.2, 0, 1),
      a.exitStreet.road,
    );
  }
}
export function transitPassengers(vehicle, t, near, emit, queue) {
  const cycle = Math.floor((t + vehicle.offset) / vehicle.duration);
  if (!vehicle.runs || vehicle.cycle !== cycle) {
    vehicle.runs = [cycle - 1, cycle, cycle + 1].map(
      (i) => vehicle.runs?.find((r) => r.cycle === i) ?? serviceRun(vehicle, i),
    );
    vehicle.cycle = cycle;
  }
  for (const run of vehicle.runs) {
    const u = t - run.start;
    if (u < -13 || u > vehicle.duration + 13) continue;
    for (const c of run.calls) {
      if (Math.abs(u - c.at) > (vehicle.m === 2 ? 9 : 13) || !near(c.stop))
        continue;
      const since = u - c.at;
      // Arrival and departure overlap during a stop, but refer to distinct riders.
      for (let k = 0; k < 2; k++) {
        if (k === 0 ? since < 0 : since > vehicle.r.dwell) continue;
        const count = k === 0 ? c.off : c.on;
        const base = k === 0 ? c.firstOff : c.firstOn;
        if (!count) continue;
        // Cada lista contiene solo viajes que podrían estar caminando o
        // esperando durante este minuto. El reloj puede avanzar o retroceder.
        const bucket = Math.floor(u);
        const slot = k === 0 ? "exits" : "entries";
        let window = c[slot];
        if (!window || window.bucket !== bucket) {
          window = c[slot] = { bucket, people: [] };
          for (let i = 0; i < count; i++) {
            const a = riderAt(vehicle, run, base + i);
            if (
              k === 0
                ? a.offAt < bucket + 1 &&
                  a.start + a.duration > run.start + bucket
                : a.start < run.start + bucket + 1 && a.boardAt + 0.06 > bucket
            )
              window.people.push(a);
          }
        }
        for (const a of window.people) {
          // El seguimiento individual se actualiza por separado. Dentro del
          // vehículo, los pasajeros no necesitan repetir su cálculo de posición.
          if (
            k === 0
              ? u < a.offAt || t >= a.start + a.duration
              : t < a.start || u >= a.boardAt + 0.06
          )
            continue;
          if (
            queue &&
            k === 1 &&
            vehicle.m !== 5 &&
            u >= a.arrive &&
            u < a.boardAt
          ) {
            queue(a);
            continue;
          }
          samplePassenger(a, t - a.start);
          if (!a.onboard && !a.inside) emit(a);
        }
      }
    }
  }
}
// Stable ID sampling prevents unrelated actors from flickering during zoom.
export function keep(id, threshold) {
  return (Math.imul(id, 2654435761) >>> 0) / 4294967296 < threshold;
}
export function detail(distance) {
  const people = clamp((48 - distance) / 25, 0, 1);
  const cars = clamp(48 / distance, 0.035, 1);
  const buses = clamp(68 / distance, 0.16, 1);
  return [cars * cars, buses, 1, people, buses, 1];
}

// Project the platform onto nearby streets that have building frontage.
// Keep multiple approaches so riders disperse along the street network.
function accessStreets(stop, range = 4) {
  const choices = [];
  for (const road of roads) {
    if (road.kind === 3 || road.doors.length < 3) continue;
    let best = Infinity,
      d;
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [u, v] = road.points[i];
      if (
        stop.x < Math.min(x, u) - range ||
        stop.x > Math.max(x, u) + range ||
        stop.z < Math.min(z, v) - range ||
        stop.z > Math.max(z, v) + range
      )
        continue;
      const dx = u - x,
        dz = v - z;
      const p = clamp(
        ((stop.x - x) * dx + (stop.z - z) * dz) / (dx * dx + dz * dz || 1),
        0,
        1,
      );
      const distance = Math.hypot(stop.x - x - p * dx, stop.z - z - p * dz);
      if (distance < best) {
        best = distance;
        d = road.ends[i - 1] + p * (road.ends[i] - road.ends[i - 1]);
      }
    }
    if (d === undefined) continue;
    const score = best + 0.6 * Math.abs(doorNear(road, d).d - d);
    choices.push({ road, d, distance: best, score });
  }
  if (!choices.length && range === 4) return accessStreets(stop, Infinity);
  return choices.sort((a, b) => a.score - b.score).slice(0, 3);
}
function stairs(a, access, walk, d, offset, p) {
  const surface = locate(access.road, access.d, walk);
  locate(a.r, d, offset, a);
  a.x = surface.x + (a.x - surface.x) * p;
  a.z = surface.z + (a.z - surface.z) * p;
  a.y = 0.085 - (a.vehicle.m === 2 ? 0.305 * p : 0);
}
