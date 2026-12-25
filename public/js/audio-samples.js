// Loops start muted. One-shots share decoded buffers, with a fresh source per event.
// Keep the procedural mix available while assets load and if a fetch fails.
import { clamp, smooth } from './core.js';

export function createSamples(ac, { exhaust, outside, engine, sim, police, train }, knob, gain) {
  const loops = {}, clips = {};
  const scrapePan = ac.createStereoPanner();
  scrapePan.connect(sim);
  const buses = { idle: exhaust, growl: exhaust, howl: exhaust, skid: outside, 'rear-lock': outside, nos: engine, road: outside, rain: sim, scrape: scrapePan,
    wail: police, yelp: police, rails: train, traction: train };
  const setSide = knob(scrapePan.pan);
  function loop(buffer, to, offset = 0) {
    const source = ac.createBufferSource(), volume = gain(0, to);
    source.buffer = buffer;
    source.loop = true;
    source.connect(volume);
    source.start(0, offset);
    return { level: knob(volume.gain, 0.025), rate: knob(source.playbackRate, 0.04) };
  }
  async function load(name) {
    try {
      const response = await fetch(new URL('../audio/' + name + '.wav', import.meta.url));
      if (!response.ok) throw new Error(response.statusText);
      const buffer = await ac.decodeAudioData(await response.arrayBuffer());
      if (buses[name]) loops[name] = loop(buffer, buses[name]);
      else clips[name] = buffer;
      return true;
    } catch (error) {
      console.warn('Audio sample unavailable:', name, error);
      return false;
    }
  }
  function play(name, to, volume, rate = 1, offset = 0) {
    if (!clips[name]) return false;
    const source = ac.createBufferSource();
    source.buffer = clips[name];
    source.playbackRate.value = rate;
    const output = gain(volume, to);
    source.connect(output);
    source.start(ac.currentTime, offset);
    return output.gain;
  }
  const assets = [...Object.keys(buses), 'valve', 'shift', 'impact', 'overrun', 'traffic', 'handbrake-pull', 'handbrake-release'];
  const ready = Promise.all(assets.map(load)).then(results => results.every(Boolean));
  let leverDown = false, leverGain = null;
  let cutUntil = 0, flareUntil = 0, boostStart = null, nextPop = 0;
  return {
    ready,
    siren(level, urgency, pitch) {
      // Crossfade at equal power. A single available recording covers both ranges.
      if (!loops.wail) urgency = 1;
      else if (!loops.yelp) urgency = 0;
      loops.wail?.rate(1.08 * pitch);
      loops.yelp?.rate(0.97 * pitch);
      loops.wail?.level(0.94 * level * Math.sqrt(1 - urgency));
      loops.yelp?.level(0.79 * level * Math.sqrt(urgency));
      return !!(loops.wail || loops.yelp);
    },
    metro(level, speed, pitch) {
      loops.rails?.rate((0.38 + 0.025 * speed) * pitch);
      loops.traction?.rate((0.46 + 0.022 * speed) * pitch);
      loops.rails?.level(1.12 * level * smooth(0, 18, speed));
      loops.traction?.level(0.58 * level * smooth(0, 7, speed));
      return !!(loops.rails || loops.traction);
    },
    // Each traffic voice has its own phase and Doppler shift, but shares one decoded clip.
    traffic(to) {
      let pass;
      return (level, rate) => {
        if (!pass && clips.traffic && level > 0) pass = loop(clips.traffic, to, Math.random() * clips.traffic.duration);
        pass?.level(level);
        pass?.rate(rate);
        return !!pass;
      };
    },
    surface(speed, contact, wet) {
      loops.road?.level(0.34 * contact * speed ** 1.15 * (1 - 0.35 * wet));
      loops.road?.rate(0.64 + 0.58 * speed);
      return loops.road ? 0.38 : 1;
    },
    rain(level) {
      loops.rain?.level(0.93 * level);
      return loops.rain ? 0.05 : 1;
    },
    scrape(level, side, speed) {
      setSide(side * 0.65);
      loops.scrape?.level(1.08 * level);
      loops.scrape?.rate(0.68 + 0.5 * speed);
      return loops.scrape ? 0.16 : 1;
    },
    impact(to, force, wall) {
      return play('impact', to, force * (wall ? 0.68 : 1.15), (wall ? 0.78 : 0.94) + Math.random() * 0.17);
    },
    lift(rpm) {
      if (ac.currentTime < nextPop) return;
      nextPop = ac.currentTime + 0.65;
      play('overrun', exhaust, 1.32 * smooth(0.42, 0.9, rpm), 0.95 + rpm * 0.29, Math.random() < 0.5 ? 0 : 0.255);
    },
    shift(direction) {
      play('shift', engine, direction > 0 ? 0.55 : 0.33, direction > 0 ? 1.2 : 0.94, 0.15);
      if (direction > 0) cutUntil = ac.currentTime + 0.065;
      else flareUntil = ac.currentTime + 0.18;
    },
    engine(rpm, gas, pitch) {
      const flare = Math.max(0, (flareUntil - ac.currentTime) / 0.18);
      const rev = Math.max(950, (rpm + 0.07 * flare) * 8800);
      const load = Math.max(gas, flare * 0.7);
      const power = ac.currentTime < cutUntil ? 0.17 : 0.31 + 0.69 * load;
      const low = smooth(1250, 2040, rev), high = smooth(4500, 6450, rev);
      // Match the dominant exhaust orders to the worklet (1.5 and 3 pulses per revolution).
      const idle = loops.idle ? Math.sqrt(1 - low) : 0;
      const growl = loops.growl ? Math.sqrt(low * (1 - high)) : 0;
      const howl = loops.howl ? Math.sqrt(high) : 0;
      loops.idle?.rate(clamp(rev / 850, 0.8, 1.8) * pitch);
      loops.growl?.rate(clamp(rev / 3600, 0.38, 2.2) * pitch);
      loops.howl?.rate(clamp(rev / 7800, 0.55, 1.8) * pitch);
      loops.idle?.level(idle * (0.42 + 0.58 * power));
      loops.growl?.level(growl * power * 1.48);
      loops.howl?.level(howl * power * 1.66);
      // Leave the original exhaust at full strength wherever a recording is missing.
      return 1 - 0.74 * (idle * idle + growl * growl + howl * howl);
    },
    nitro(on, speed) {
      // Follow the actual boost state, including replays, empty tanks and quick taps.
      if (on !== (boostStart !== null)) {
        play('valve', engine, on ? 0.74 : 0.39, on ? 1 : 0.78);
        boostStart = on ? ac.currentTime : null;
      }
      // The initial pressure surge settles so the driver can still hear shifts.
      const surge = on ? Math.exp(-(ac.currentTime - boostStart) / 0.32) : 0;
      loops.nos?.rate(0.74 + 0.002 * speed + 0.18 * surge);
      loops.nos?.level(on ? 0.38 + 0.62 * surge : 0);
      return loops.nos ? 0.13 : 0.55;
    },
    handbrake(down, leverLevel, lock, speed) {
      // End the ratchet early on a short tap. Holding the lever never repeats it.
      if (down !== leverDown) {
        if (leverGain) leverGain.setTargetAtTime(0, ac.currentTime, 0.006);
        leverGain = leverLevel && play(down ? 'handbrake-pull' : 'handbrake-release', sim, leverLevel, down ? 1.24 : 1);
        leverDown = down;
      }
      loops['rear-lock']?.rate(0.73 + 0.32 * speed);
      loops['rear-lock']?.level(0.67 * lock);
      return !!loops['rear-lock'];
    },
    skid(slip, level) {
      loops.skid?.rate(0.84 + 0.26 * slip);
      loops.skid?.level(0.36 * level);
      return loops.skid ? 0.32 : 1;
    },
  };
}
