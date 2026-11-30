// Pure weather state machine. No three.js. `rng` is injected so tests are repeatable.
// States change every 60 to 150 seconds. cloud and rain glide toward the target of the current state, they never jump.
export const STATES = {
  clear: { cloud: 0.05, rain: 0, next: [["clear", 1], ["cloudy", 3]] },
  cloudy: { cloud: 0.65, rain: 0, next: [["clear", 3], ["rain", 3], ["cloudy", 1]] },
  rain: { cloud: 0.9, rain: 0.6, next: [["cloudy", 3], ["storm", 2], ["clear", 1]] },
  storm: { cloud: 1, rain: 1, next: [["rain", 4], ["cloudy", 1]] },
};

export function createWeather(rng = Math.random, start = "clear") {
  let name = start;
  let left = 90;
  let cloud = STATES[start].cloud;
  let rain = STATES[start].rain;

  function pick() {
    const list = STATES[name].next;
    let r = rng() * list.reduce((s, [, w]) => s + w, 0);
    for (const [n, w] of list) if ((r -= w) < 0) return n;
    return list[0][0];
  }

  function update(dt) {
    left -= dt;
    if (left <= 0) {
      name = pick();
      left = 60 + rng() * 90;
    }
    const k = Math.min(1, dt / 15); // about 15 seconds to settle
    cloud += (STATES[name].cloud - cloud) * k;
    rain += (STATES[name].rain - rain) * k;
    return { name, cloud, rain, storm: name === "storm" };
  }
  return { update, get: () => ({ name, cloud, rain, storm: name === "storm" }) };
}
